import { hudAuthorized,json,trustedRequest } from "../../../lib/http.ts";
import { store } from "../../../lib/store.ts";
import { telemetry } from "../../../lib/connectors/system.ts";

export const dynamic = "force-dynamic";
let active = 0;

export async function GET(request: Request) {
  if (!trustedRequest(request)) return json({error:"Loopback request required."},403);
  if (!hudAuthorized(request)) return json({error:"HUD bearer token required."},401);
  const query=new URL(request.url).searchParams;
  const version=query.get("version");
  if (query.getAll("version").length>1 || (version!==null && version!=="1" && version!=="2")) return json({error:"Unsupported HUD version."},400);
  const snapshot=()=>{
    if (version!=="2") return store().hud();
    const overview=store().overview();
    return {version:2,cards:overview.hud.cards,brief:overview.brief,system:telemetry()};
  };
  if (query.get("stream") !== "1") return json(snapshot());
  if (active >= 4) return json({error:"The HUD stream limit is reached."},429);

  const first = JSON.stringify(snapshot());
  const encoder = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      active++;
      let last = first;
      let elapsed = 0;
      let closed = false;
      const interval = setInterval(() => {
        try {
          if (controller.desiredSize! <= 0) return stop();
          const current = JSON.stringify(snapshot());
          elapsed++;
          if (current !== last) {
            last = current;
            elapsed = 0;
            controller.enqueue(encoder.encode(`event: cards\ndata: ${current}\n\n`));
          } else if (elapsed >= 15) {
            elapsed = 0;
            controller.enqueue(encoder.encode(": heartbeat\n\n"));
          }
        } catch {
          stop();
        }
      },1000);
      stop = () => {
        if (closed) return;
        closed = true;
        active--;
        clearInterval(interval);
        request.signal.removeEventListener("abort",stop);
        try { controller.close(); } catch { /* Already canceled by the consumer. */ }
      };
      controller.enqueue(encoder.encode(`retry: 2000\nevent: cards\ndata: ${last}\n\n`));
      if (request.signal.aborted) stop();
      else request.signal.addEventListener("abort",stop,{once:true});
    },
    cancel() { stop(); },
  });
  return new Response(body,{headers:{
    "Content-Type":"text/event-stream; charset=utf-8","Cache-Control":"no-store, no-transform",
  }});
}
