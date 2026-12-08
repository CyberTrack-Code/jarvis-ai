import { z } from "zod";
import { json,readJson,trustedRequest } from "../../../lib/http.ts";
import { pcmWave,windowsSpeech } from "../../../lib/connectors/voice.ts";
import { text } from "../../../lib/validation.ts";

export const dynamic="force-dynamic";
const input=z.discriminatedUnion("kind",[
  z.strictObject({kind:z.literal("speak"),text:text(320)}),
  z.strictObject({kind:z.literal("recognize"),audio:z.string().min(64).max(172000).regex(/^[A-Za-z0-9+/]+=*$/)}),
]);
let executing=0;
export async function POST(request:Request) {
  if (!trustedRequest(request,true)) return json({error:"Same-origin loopback request required."},403);
  if (process.platform!=="win32") return json({error:"Windows speech is unavailable."},503);
  try {
    const parsed=input.safeParse(await readJson(request));
    if (!parsed.success) return json({error:"Invalid speech request."},400);
    const payload=parsed.data;
    if (payload.kind==="recognize" && !pcmWave(Buffer.from(payload.audio,"base64"))) return json({error:"Use a short mono 16 kHz PCM recording."},400);
    if (executing>=2) return json({error:"Windows speech is busy."},429);
    executing++;
    try {
      const result=await windowsSpeech(payload,request.signal);
      if (payload.kind==="speak") return new Response(Buffer.from(result,"base64"),{headers:{"Content-Type":"audio/wav","Cache-Control":"no-store"}});
      const recognized=z.object({text:z.string().max(400),confidence:z.number().min(0).max(1)}).parse(JSON.parse(result));
      return json(recognized);
    } finally {executing--;}
  } catch {return json({error:"Windows speech could not complete this request."},503);}
}
