import { json,trustedRequest } from "../../../lib/http.ts";
import { telemetry } from "../../../lib/connectors/system.ts";
import { store } from "../../../lib/store.ts";

export const dynamic="force-dynamic";
const snapshot=()=>({...store().overview(),system:telemetry()});

let active=0;
export async function GET(request:Request) {
  if (!trustedRequest(request)) return json({error:"Loopback request required."},403);
  if (new URL(request.url).searchParams.get("stream")!=="1") return json(snapshot());
  if (active>=4) return json({error:"The preview stream limit is reached."},429);
  const encoder=new TextEncoder();
  active++;
  let close=()=>{};
  const stream=new ReadableStream<Uint8Array>({
    start(controller) {
      let previous="";
      let tick=0;
      let closed=false;
      const flush=()=>{
        try {
          if (controller.desiredSize!<=0) return close();
          const current=JSON.stringify(snapshot());
          if (current!==previous) {previous=current;controller.enqueue(encoder.encode(`event: overview\ndata: ${current}\n\n`));}
          else if (++tick%12===0) controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {close();}
      };
      const timer=setInterval(flush,1500);
      close=()=>{
        if (closed) return;
        closed=true;active--;clearInterval(timer);
        request.signal.removeEventListener("abort",close);
        try {controller.close();} catch { /* Consumer closed. */ }
      };
      request.signal.addEventListener("abort",close,{once:true});
      if (request.signal.aborted) close(); else flush();
    },
    cancel(){close();},
  });
  return new Response(stream,{headers:{"Content-Type":"text/event-stream; charset=utf-8","Cache-Control":"no-store, no-transform"}});
}
