import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

// Ported from the ChronoMorph Studio council harness. The model order and
// strict six-attempt ledger belong to the Jarvis release.
const root = fileURLToPath(new URL("../",import.meta.url));
const directory = path.join(root,".runtime","council-v1");
const log = path.join(root,"DEBATE_LOG.md");
const order = ["sonnet","neon","deepseek","sonnet","neon","deepseek"];
const models = {
  sonnet:"anthropic/claude-sonnet-5.5",
  neon:"google/gemini-4-neon",
  deepseek:"deepseek/deepseek-v4.1-flash",
};
const personas = {
  sonnet:"You are the Principal Security Prosecutor and Design Director. Review Jarvis trust boundaries, interface hierarchy, keyboard use and unsupported release claims.",
  neon:"You are the quantitative accessibility and acceptance reviewer. Audit contrast, dimensions, data integrity and reproducibility of the test evidence.",
  deepseek:"You are the failure-mode and edge-case reviewer. Examine atomic writes, filtering, null states, race behavior, malformed inputs and offline recovery.",
};
const rubric = "Judge the Jarvis single-user Windows release independently against the declared gates supplied from AGENTS.md. If all gates pass and zero mandatory blockers remain, you MUST award 10.0 / 10. For a lower score name each failed gate and the concrete defect or missing required evidence. Do not deduct for preferences, integrations outside the declared scope, or future work. Do not infer a pass from another reviewer's score. Distinguish settled gates from any mandatory blocker. Put the numerical verdict on the last nonempty line, including absolutely no text after it. The line must be plain text, with no bold, punctuation, commentary or postscript. Write it in this exact format: Score: X.X / 10";
const file = (round,kind) => path.join(directory,`round-${round}.${kind}.json`);
const hash = value => createHash("sha256").update(value).digest("hex");

function archive() {
  if (!fs.existsSync(file(1,"reservation"))) return;
  const sections = ["# Jarvis AI v1.0 council record","Six completion attempts are allowed. Each response below is the reviewer’s verbatim message content. Request metadata and any transport failures appear outside the quotation."];
  for (const [index,alias] of order.entries()) {
    const round = index+1;
    if (!fs.existsSync(file(round,"reservation"))) continue;
    const reservation = JSON.parse(fs.readFileSync(file(round,"reservation"),"utf8"));
    const receipt = fs.existsSync(file(round,"receipt")) ? JSON.parse(fs.readFileSync(file(round,"receipt"),"utf8")) : null;
    sections.push(`## Round ${round} · ${alias.charAt(0).toUpperCase() + alias.slice(1)}`);
    sections.push(`- Requested model \`${reservation.model}\`\n- Submitted ${reservation.characters} characters and ${reservation.bytes} UTF-8 bytes\n- Packet SHA-256 \`${reservation.digest}\`\n- Response ${receipt?.status ?? "receipt missing"}${receipt?.id ? ` · \`${receipt.id}\`` : ""}${receipt?.model ? ` · \`${receipt.model}\`` : ""}`);
    if (receipt?.error) sections.push(`Receipt status. ${receipt.error}`);
    if (typeof receipt?.content === "string" && receipt.content) {
      const fence = "`".repeat(Math.max(3,...(receipt.content.match(/`+/g) ?? []).map(run => run.length+1)));
      sections.push(`${fence}\n${receipt.content}${receipt.content.endsWith("\n") ? "" : "\n"}${fence}`);
    }
  }
  fs.writeFileSync(log,sections.join("\n\n") + "\n");
}

const [roundArgument,alias,promptFile,option,...extra] = process.argv.slice(2);
if (roundArgument === "--archive" && !alias) {
  archive();
  process.exit(0);
}
const round = Number(roundArgument);
if (!/^[1-6]$/.test(roundArgument ?? "") || alias !== order[round-1] || !promptFile || (option && option !== "--check") || extra.length) {
  throw new Error("Use node scripts/council.mjs <1–6> <scheduled alias> <packet file> [--check].");
}

const packet = fs.readFileSync(promptFile,"utf8").trim();
if (!packet) throw new Error("Council packets must not be empty.");
const model = models[alias];
const body = JSON.stringify({
  model,max_tokens:6000,reasoning:alias==="deepseek" ? {enabled:false} : {effort:"low"},
  provider:{max_price:{prompt:10,completion:40}},
  messages:[
    {role:"system",content:rubric},
    {role:"user",content:`${personas[alias]}\nRound ${round} of 6 · ${round<=3 ? "architecture, security and UX audit" : "final release sign-off"}\n\n${packet}`},
  ],
});
const characters = body.length;
const bytes = Buffer.byteLength(body,"utf8");
if (characters>=10999 || bytes>=10999) throw new Error("The complete council submission must be under 10,999 characters and UTF-8 bytes.");
const digest = hash(packet);
if (option === "--check") {
  process.stdout.write(`Round ${round} validated · ${characters} characters · ${bytes} bytes\n`);
  process.exit(0);
}
const key = process.env.OPENROUTER_API_KEY;
if (!key) throw new Error("Missing OPENROUTER_API_KEY.");
if (fs.existsSync(log) && new RegExp(`^## Round ${round} ·`,"m").test(fs.readFileSync(log,"utf8"))) {
  throw new Error(`Round ${round} already appears in the release archive.`);
}
fs.mkdirSync(directory,{recursive:true});
for (let previous=1;previous<round;previous++) {
  if (!fs.existsSync(file(previous,"receipt"))) throw new Error(`Round ${previous} must finish before Round ${round}.`);
}
if (fs.existsSync(file(round,"reservation"))) throw new Error(`Round ${round} is already reserved. Council retries are prohibited.`);
fs.writeFileSync(file(round,"reservation"),JSON.stringify({round,alias,model,characters,bytes,digest},null,2)+"\n",{flag:"wx",flush:true});

let receipt;
try {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions",{
    method:"POST",redirect:"error",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},
    signal:AbortSignal.timeout(180000),body,
  });
  const data = await response.json();
  const review = data.choices?.[0];
  const content = typeof review?.message?.content === "string" ? review.message.content : null;
  const verdict = /^(?:\*\*)?Score: (10\.0|[0-9]\.\d) \/ 10(?:\.0)?\s*(?:\*\*)?\.?$/.exec(content?.trim().split(/\r?\n/).at(-1) ?? "");
  const error = !response.ok ? `OpenRouter rejected the submission (HTTP ${response.status}).`
    : data.model!==model && !data.model?.startsWith(model+"-") ? "The provider returned an unexpected model."
    : review?.finish_reason!=="stop" ? `The response is incomplete (${review?.finish_reason ?? "unknown"}).`
    : !verdict ? "The reviewer did not return a recognized final score." : null;
  receipt = {status:response.status,id:data.id ?? null,model:data.model ?? null,content,error,score:error ? null : verdict[1]};
} catch (error) {
  receipt = {status:"transport failure",id:null,model:null,content:null,error:`The reserved request ended with ${error.name}.`,score:null};
}
fs.writeFileSync(file(round,"receipt"),JSON.stringify(receipt,null,2)+"\n",{flag:"wx",flush:true});
archive();
if (receipt.content) process.stdout.write(receipt.content + "\n");
if (receipt.error) {
  process.stderr.write(receipt.error + "\n");
  process.exitCode = 2;
}
