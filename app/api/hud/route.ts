import { hudAuthorized,json,trustedRequest } from "../../../lib/http.ts";
import { store } from "../../../lib/store.ts";

export const dynamic = "force-dynamic";
let active = 0;

export async function GET(request: Request) {
  if (!trustedRequest(request)) return json({error:"Loopback request required."},403);
  if (!hudAuthorized(request)) return json({error:"HUD bearer token required."},401);
  if (new URL(request.url).searchParams.get("stream") !== "1") return json(store().hud());
  if (active >= 4) return json({error:"The HUD stream limit is reached."},429);

  const first = JSON.stringify(store().hud());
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
          const current = JSON.stringify(store().hud());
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
