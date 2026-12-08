import { json,readJson,trustedRequest } from "../../../lib/http.ts";
import { InputError,store } from "../../../lib/store.ts";
import { mutation } from "../../../lib/validation.ts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!trustedRequest(request)) return json({error:"Loopback request required."},403);
  const query = new URL(request.url).searchParams;
  const file = query.get("file");
  const project = query.get("project");
  if (query.get("preview") === "hud") return json(store().hud());
  if (file !== null) {
    const id = Number(file);
    const attachment = Number.isSafeInteger(id) && id > 0 ? store().projectFile(id) : undefined;
    if (!attachment) return json({error:"Attachment not found."},404);
    const name = encodeURIComponent(attachment.name.toWellFormed()).replace(/['()*]/g,char => "%" + char.charCodeAt(0).toString(16));
    return new Response(new Uint8Array(attachment.bytes),{ headers:{
      "Content-Type":"application/octet-stream","Cache-Control":"no-store",
      "Content-Disposition":`attachment; filename*=UTF-8''${name}`,
    } });
  }
  if (project !== null) {
    const id = Number(project);
    return Number.isSafeInteger(id) && id > 0 ? json(store().projectAssets(id)) : json({error:"Invalid project."},400);
  }
  return json(store().state());
}

export async function POST(request: Request) {
  if (!trustedRequest(request,true)) return json({error:"Same-origin loopback request required."},403);
  try {
    const parsed = mutation.safeParse(await readJson(request));
    if (!parsed.success) return json({error:"Check the values you entered and try again."},400);
    if (parsed.data.type==="chat") return json({error:"Chat replies use the streaming chat endpoint."},400);
    await store().mutate(parsed.data);
    return json(store().state());
  } catch (error) {
    if (error instanceof InputError) return json({error:error.message},400);
    console.error("Jarvis could not complete a database operation.",error instanceof Error ? error.name : "");
    return json({error:"The workstation couldn’t save that change."},500);
  }
}
