import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { json,readJson,trustedRequest } from "../../../lib/http.ts";
import { InputError,store } from "../../../lib/store.ts";
import { text } from "../../../lib/validation.ts";
import { briefMarkdown } from "../../../lib/briefing.ts";
import { offlineCall,planned } from "../../../lib/agent/offline.ts";
import { providerFor,streamModel } from "../../../lib/agent/providers.ts";
import { isTool,runTool,resolveTool } from "../../../lib/agent/tools.ts";
import type { PlanBlock } from "../../../lib/domain.ts";

export const dynamic="force-dynamic";
const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const input=z.union([z.strictObject({run:z.uuid(),text:text(4000)}),z.strictObject({run:z.uuid(),regenerate:id}),
  z.strictObject({approval:id,approve:z.boolean()})]);
let active=0;

export async function POST(request:Request) {
  if (!trustedRequest(request,true)) return json({error:"Same-origin loopback request required."},403);
  try {
    const received=input.safeParse(await readJson(request));
    if (!received.success) return json({error:"Enter a valid chat message."},400);
    const data=received.data;
    const db=store();
    if ("approval" in data) {
      resolveTool(db,data.approval,data.approve);
      return json(db.state());
    }
    if (active>=2) return json({error:"Jarvis is finishing another turn."},429);
    const regenerating="regenerate" in data;
    const turn=db.startTurn(data.run,"text" in data ? data.text : undefined,regenerating ? data.regenerate : undefined);
    const cancel=new AbortController();
    const signal=AbortSignal.any([request.signal,cancel.signal]);
    const utf8=new TextEncoder();
    active++;
    const body=new ReadableStream<Uint8Array>({
      async start(controller) {
        let result="";
        let plan:PlanBlock[]|undefined;
        let day:string|undefined;
        let outcome:"finished"|"stopped"|"error"="finished";
        let order=0;
        const emit=(event:string,value:unknown) => {
          signal.throwIfAborted();
          controller.enqueue(utf8.encode(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`));
        };
        const write=(part:string) => {
          if (result.length+part.length>28000) throw new Error("Output exceeded its size limit.");
          result+=part;emit("delta",{text:part});
        };
        const paced=async (value:string) => {
          for (const part of value.match(/\S+\s*|\s+/gu) ?? []) {
            write(part);
            await delay(12,undefined,{signal});
          }
        };
        const executeTool=(name:string,args:unknown,approval:boolean) => {
          if (!isTool(name) || order>=12) return "This tool is unavailable.";
          signal.throwIfAborted();
          const {receipt,output}=runTool(db,data.run,++order,{name,args},approval);
          emit("tool",receipt);
          return output;
        };
        try {
          emit("start",{id:turn.id,user:turn.user,text:turn.prompt,regenerating});
          const state=db.state();
          const provider=providerFor(state.agentProvider);
          const draft=planned(turn.prompt,state);
          const command=offlineCall(turn.prompt,state.today);
          if (draft) {
            plan=draft.plan.length ? draft.plan : undefined;day=draft.day;
            await paced(draft.text);
            if (plan) emit("plan",{plan,day});
          } else if (/^\/brief(?:\s|$)|^(?:show )?(?:morning |evening |daily )?briefing$/i.test(turn.prompt)) {
            await paced(briefMarkdown(state.briefing));
          } else if (regenerating && turn.previous.length) {
            await paced(`**Previous actions**\n\n${turn.previous.map(item => `- ${item.receipt} (${item.status})`).join("\n")}`);
          } else if (command && !regenerating) {
            await paced(executeTool(command.name,command.args,false));
          } else if (provider) {
            emit("progress",{text:provider.type==="ollama" ? "Waiting for the local model…" : "Waiting for OpenRouter…"});
            const recent=state.messages.filter(item=>item.text && item.id<turn.user).slice(-6)
              .map(({role,text})=>({role,content:text.slice(0,1200)}));
            try {
              await streamModel(provider,turn.prompt,state.today,signal,write,(name,args)=>executeTool(name,args,true),recent,regenerating);
              if (!result) await paced(order ? "Review the tool results above." : "The configured model returned no text.");
            } catch {
              signal.throwIfAborted();
              if (!result && !order) await paced("The configured model is unavailable. Local commands still work. Try **/plan**, **/brief**, or **show my calendar**.");
              else {outcome="error";emit("problem",{text:"The model connection ended. Tool receipts above show any actions already recorded."});}
            }
          } else {
            await paced(regenerating && command ? "This reply can be regenerated without repeating the action. Send a fresh command to run it again." :
              "I can **plan your day**, **recall a memory**, or update the workstation. Try `/brief`, `schedule Deep Work at 9 AM tomorrow`, or `/log $18.50 Lunch under Wants`.");
          }
        } catch {
          outcome=signal.aborted ? "stopped" : "error";
          if (!signal.aborted) emit("problem",{text:"Jarvis could not finish this reply."});
        } finally {
          if (signal.aborted) outcome="stopped";
          try {
            db.finishTurn(data.run,result,outcome,plan,day);
            if (!signal.aborted) emit("finish",{id:turn.id,status:outcome});
          } finally {
            active--;
            try { controller.close(); } catch { /* The client closed its connection. */ }
          }
        }
      },
      cancel() { cancel.abort(); },
    });
    return new Response(body,{headers:{"Content-Type":"text/event-stream; charset=utf-8","Cache-Control":"no-store, no-transform","X-Accel-Buffering":"no"}});
  } catch (error) {
    return json({error:error instanceof InputError ? error.message : "The generation could not be started."},error instanceof InputError ? 400 : 500);
  }
}
