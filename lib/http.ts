import { timingSafeEqual } from "node:crypto";
import { InputError } from "./store.ts";

export function trustedRequest(request: Request, write = false) {
  const host = request.headers.get("host");
  if (!host || host !== process.env.JARVIS_HTTP_HOST) return false;
  const origin = request.headers.get("origin");
  if ((write || origin !== null) && origin !== `http://${host}`) return false;
  const site = request.headers.get("sec-fetch-site");
  return !site || site === "same-origin" || site === "none";
}

export function hudAuthorized(request: Request) {
  const token = process.env.JARVIS_HUD_TOKEN;
  const provided = request.headers.get("authorization");
  if (!token || !provided?.startsWith("Bearer ")) return false;
  const expected = Buffer.from(token);
  const actual = Buffer.from(provided.slice(7));
  return actual.length === expected.length && timingSafeEqual(actual,expected);
}

export function json(body: unknown, status = 200) {
  return Response.json(body,{ status,headers:{"Cache-Control":"no-store"} });
}

export async function readJson(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new InputError("Use an application/json request.");
  }
  const limit = 380000;
  if (!request.body || Number(request.headers.get("content-length")) > limit) throw new InputError("The request exceeds the size limit.");
  const stream = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const {done,value} = await stream.read();
      if (done) break;
      bytes += value.length;
      if (bytes > limit) {
        void stream.cancel().catch(() => {});
        throw new InputError("The request exceeds the size limit.");
      }
      chunks.push(value);
    }
    return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError("The request contains invalid JSON.");
  } finally {
    stream.releaseLock();
  }
}
