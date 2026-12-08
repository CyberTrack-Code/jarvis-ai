import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { mkdirSync,readFileSync,writeFileSync } from "node:fs";
import { dirname,resolve } from "node:path";

process.env.NEXT_TELEMETRY_DISABLED = "1";
const dev = process.argv.includes("--dev");
const port = Number(process.env.JARVIS_PORT || "4317");
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("JARVIS_PORT must be 1024–65535.");
const host = `127.0.0.1:${port}`;
process.env.JARVIS_HTTP_HOST = host;

const tokenFile = resolve(process.env.JARVIS_HUD_TOKEN_FILE || ".runtime/hud-token");
if (!process.env.JARVIS_HUD_TOKEN) {
  mkdirSync(dirname(tokenFile),{recursive:true});
  try {
    writeFileSync(tokenFile,randomBytes(32).toString("hex") + "\n",{flag:"wx",mode:0o600});
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  process.env.JARVIS_HUD_TOKEN = readFileSync(tokenFile,"utf8").trim();
}
if (!/^[a-zA-Z0-9_-]{32,128}$/.test(process.env.JARVIS_HUD_TOKEN)) throw new Error("Invalid HUD token format.");

const { default: next } = await import("next");
const app = next({dev,hostname:"127.0.0.1",port});
await app.prepare();
const handle = app.getRequestHandler();
const server = createServer({requestTimeout:15000,headersTimeout:10000},(request,response) => {
  if (request.socket.remoteAddress !== "127.0.0.1" || request.headers.host !== host) {
    response.writeHead(403,{"Content-Type":"text/plain","Cache-Control":"no-store"}).end("Loopback host required.");
    return;
  }
  if (!request.url?.startsWith("/") || request.url.startsWith("//") || request.url.includes("\\")) {
    response.writeHead(400,{"Content-Type":"text/plain","Cache-Control":"no-store"}).end("Invalid request target.");
    return;
  }
  const nonce = randomBytes(18).toString("base64");
  const policy = `default-src 'none'; script-src 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'${dev ? " ws://" + host : ""}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`;
  for (const header of ["forwarded","x-forwarded-host","x-forwarded-proto","x-forwarded-port","x-forwarded-for"]) {
    delete request.headers[header];
  }
  request.headers["content-security-policy"] = policy;
  response.setHeader("Content-Security-Policy",policy);
  response.setHeader("Referrer-Policy","no-referrer");
  response.setHeader("X-Content-Type-Options","nosniff");
  response.setHeader("Cross-Origin-Resource-Policy","same-origin");
  response.setHeader("Permissions-Policy","camera=(), geolocation=(), microphone=(self), on-device-speech-recognition=(self)");
  void handle(request,response).catch(() => {
    if (!response.headersSent) response.writeHead(500,{"Content-Type":"text/plain"});
    response.end("Jarvis could not complete this request.");
  });
});
server.on("error",error => {
  process.stderr.write(`Jarvis could not listen on ${host} (${error.code || error.name}).\n`);
  process.exit(1);
});
server.listen(port,"127.0.0.1",() => process.stdout.write(`Jarvis is ready at http://${host}\n`));
