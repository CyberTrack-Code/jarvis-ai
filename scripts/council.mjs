import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

// Ported from the ChronoMorph Studio council harness. Historical rounds remain
// in the debate archive. This ledger admits only the six release sign-off rounds.
const root = fileURLToPath(new URL("../",import.meta.url));
const directory = path.join(root,".runtime","council-v2");
const log = path.join(root,"DEBATE_LOG.md");
const firstRound = 25;
const order = ["sonnet","neon","deepseek","sonnet","neon","deepseek"];
const lastRound = firstRound+order.length-1;
const marker = "## Jarvis AI v2.0 release sign-off";
const models = {
  sonnet:"anthropic/claude-sonnet-5.5",
  neon:"google/gemini-4-neon",
  deepseek:"deepseek/deepseek-v4.1-flash",
};
const personas = {
  sonnet:"Principal design and trust reviewer. Examine the ten-reference inspection and look for weak typography, dead actions, provider consent gaps and unsupported evidence.",
  neon:"Quantitative flagship UX reviewer. Verify actual chunk timing, layout spacing, typography, contrast, connector evidence and desktop launch.",
  deepseek:"Failure-mode reviewer. Look for replayed effects, unsafe approvals, abort races, fake tool reports, undefined device states and connector corruption.",
};
const rubric = "Grade Jarvis AI v2.0 independently against the AGENTS.md gates in the text packet. Deduct for concrete mandatory breaches: non-streaming chat, dead controls, missing live SQLite tool coverage, in-scope reference drift, layout/accessibility faults, or a missing required qualification receipt. Accept verbatim machine receipts and the documented ten-reference inspection as evidence. AAA navy ink supersedes white-on-blue source text. Built-in HUD plus authenticated loopback SSE satisfies the glasses gate; physical pairing, physical device actuation, standalone accessibility certification, and reviewer repository access are outside scope. Cite the gate and evidence for each deduction. If all declared gates pass and zero mandatory blockers exist, you MUST award 10.0 / 10. End with one plain last line: Score: X.X / 10";
const file = (round,kind) => path.join(directory,`round-${round}.${kind}.json`);
const hash = value => createHash("sha256").update(value).digest("hex");

function archive() {
  if (!fs.existsSync(file(firstRound,"reservation"))) return;
  const previous = fs.readFileSync(log,"utf8").split("\n"+marker)[0].trimEnd();
  const sections = [previous,marker,"Rounds 25–30 are the only additional v2.0 calls. Responses appear verbatim with request metadata and transport outcomes."];
  for (const [index,alias] of order.entries()) {
    const round = index+firstRound;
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

const [roundArgument,alias,promptFile,...options] = process.argv.slice(2);
const receiptAt = round => fs.existsSync(file(round,"receipt")) ? JSON.parse(fs.readFileSync(file(round,"receipt"),"utf8")) : undefined;
const previousPass = round => [round,round+1,round+2].every(value=>receiptAt(value)?.score==="10.0");
if (roundArgument === "--status" && !alias) {
  const completed=order.flatMap((reviewer,index)=>{
    const round=firstRound+index;
    const receipt=receiptAt(round);
    return receipt ? [{round,reviewer,score:receipt.score}] : [];
  });
  const approved=[firstRound,firstRound+3].find(previousPass);
  const next=firstRound+completed.length;
  process.stdout.write(JSON.stringify({completed,approved:approved ?? null,next:approved || next>lastRound ? null : next},null,2)+"\n");
  process.exit(0);
}
if (roundArgument === "--archive" && !alias) {
  archive();
  process.exit(0);
}
const round = Number(roundArgument);
const dryRun=options.includes("--check");
const args=options.filter(option=>option!=="--check");
if (String(round)!==roundArgument || !Number.isInteger(round) || round<firstRound || round>lastRound || alias !== order[round-firstRound] || !promptFile ||
    options.length-args.length>1 || (args.length!==0 && (args.length!==2 || args[0]!=="--image"))) {
  throw new Error("Use node scripts/council.mjs <25–30> <scheduled alias> <packet file> [--image <JPEG>] [--check].");
}

const packet = fs.readFileSync(promptFile,"utf8").trim();
if (!packet) throw new Error("Council packets must not be empty.");
const model = models[alias];
const prompt = `${personas[alias]}\nRound ${round} of ${lastRound} · v2.0 sign-off pass ${Math.floor((round-firstRound)/3)+1}\n\n${packet}`;
let image;
if (args.length) {
  const bytes=fs.readFileSync(args[1]);
  if (bytes.length<4 || bytes.length>8000 || bytes[0]!==255 || bytes[1]!==216) throw new Error("Choose a compact JPEG council exhibit.");
  image="data:image/jpeg;base64,"+bytes.toString("base64");
}
const body = JSON.stringify({
  model,max_tokens:6000,reasoning:alias==="deepseek" ? {enabled:false} : {effort:"low"},
  provider:{max_price:{prompt:10,completion:40}},
  messages:[
    {role:"system",content:rubric},
    {role:"user",content:image ? [{type:"text",text:prompt},{type:"image_url",image_url:{url:image}}] : prompt},
  ],
});
const characters = body.length;
const bytes = Buffer.byteLength(body,"utf8");
if (characters>=10999 || bytes>=10999) throw new Error("The complete council submission must be under 10,999 characters and UTF-8 bytes.");
const digest = hash(image ? packet+"\n"+image : packet);
if (dryRun) {
  process.stdout.write(`Round ${round} validated · ${characters} characters · ${bytes} bytes\n`);
  process.exit(0);
}
const key = process.env.OPENROUTER_API_KEY;
if (!key) throw new Error("Missing OPENROUTER_API_KEY.");
if (fs.existsSync(log) && new RegExp(`^## Round ${round} ·`,"m").test(fs.readFileSync(log,"utf8"))) {
  throw new Error(`Round ${round} already appears in the release archive.`);
}
fs.mkdirSync(directory,{recursive:true});
for (let previous=firstRound;previous<round;previous++) {
  if (!fs.existsSync(file(previous,"receipt"))) throw new Error(`Round ${previous} must finish before Round ${round}.`);
}
for (let prior=firstRound;prior+2<round;prior+=3) {
  if (previousPass(prior)) throw new Error("All three reviewers approved a pass. Further council calls are prohibited.");
}
const start = round-(round-firstRound)%3;
if (round!==start) {
  const first=JSON.parse(fs.readFileSync(file(start,"reservation"),"utf8"));
  if (first.digest!==digest) throw new Error("All reviewers in one pass must see the same candidate packet.");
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
