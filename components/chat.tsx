"use client";

import { useEffect,useEffectEvent,useRef,useState } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import { sse } from "../lib/agent/wire";
import { dayLabel,timeLabel } from "../lib/dates";
import type { Message,State,ToolReceipt } from "../lib/domain";
import type { Navigate } from "./navigation";
import { ChatWeather,type Save } from "./home-chat";
import { useVoice } from "./voice";
import { Button,Emblem,Empty,Icon,IconButton,Orb,Section } from "./ui";

const commands=[["/plan","Plan a day"],["/brief","Daily briefing"],["/log ","Log an activity or expense"],["/remember ","Save a memory"],["/hud ","Send to HUD"]] as const;
type Pending={ user?:Message; answer:Message };
type Start={id:number;user:number;text:string;regenerating:boolean};

export function Chat({state,save,navigate,initialItem,initialPrompt,onState}:{state:State;save:Save;navigate:Navigate;initialItem?:number;initialPrompt?:string;onState:(state:State)=>void}) {
  const [draft,setDraft]=useState(initialPrompt ?? "");
  const [live,setLive]=useState<Pending>();
  const [busy,setBusy]=useState(false);
  const [problem,setProblem]=useState("");
  const [progress,setProgress]=useState("");
  const feed=useRef<HTMLDivElement>(null);
  const recalled=useRef<HTMLDivElement>(null);
  const generation=useRef<AbortController|null>(null);
  const keepEnd=useRef(true);
  const box=useRef<HTMLInputElement>(null);
  const voice=useVoice(setDraft,true);

  useEffect(()=>()=>generation.current?.abort(),[]);
  useEffect(()=>{
    if (feed.current && keepEnd.current) feed.current.scrollTop=feed.current.scrollHeight;
  },[state.messages.length,live]);
  useEffect(()=>{if (initialItem) recalled.current?.scrollIntoView({block:"center"});},[initialItem]);

  async function generate(payload:{text:string}|{regenerate:number}) {
    if (generation.current || ("text" in payload && !payload.text.trim())) return;
    const abort=new AbortController();
    generation.current=abort;
    setBusy(true);setProblem("");setProgress("");keepEnd.current=true;
    let seen=false;
    let id:number|undefined;
    try {
      const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},
        signal:abort.signal,body:JSON.stringify({run:crypto.randomUUID(),...payload})});
      if (!response.ok || !response.body) throw new Error((await response.json()).error ?? "Jarvis could not start this reply.");
      for await (const event of sse(response.body)) {
        const value=JSON.parse(event.data);
        if (event.event==="start") {
          const start=value as Start;
          id=start.id;seen=true;
          if ("text" in payload) setDraft("");
          setLive({user:start.regenerating ? undefined : {id:start.user,role:"user",text:start.text,day:null,plan:null,added:0},
            answer:{id:start.id,role:"assistant",text:"",day:null,plan:null,added:0,tools:[],status:"running"}});
        } else if (event.event==="delta") {
          setLive(previous=>previous ? {...previous,answer:{...previous.answer,text:previous.answer.text+value.text}} : previous);
        } else if (event.event==="plan") {
          setLive(previous=>previous ? {...previous,answer:{...previous.answer,plan:value.plan,day:value.day}} : previous);
        } else if (event.event==="tool") {
          setLive(previous=>previous ? {...previous,answer:{...previous.answer,tools:[...(previous.answer.tools ?? []),value as ToolReceipt]}} : previous);
        } else if (event.event==="progress") setProgress(value.text);
        else if (event.event==="problem") setProblem(value.text);
      }
    } catch (error) {
      if (!abort.signal.aborted) setProblem(error instanceof Error ? error.message : "Jarvis could not finish this reply.");
    } finally {
      try {
        if (seen) {
          for (let attempt=0;attempt<6;attempt++) {
            const response=await fetch("/api/workstation",{cache:"no-store"});
            if (!response.ok) break;
            const snapshot:State=await response.json();
            if (snapshot.messages.some(item=>item.id===id && item.status!=="running")) {onState(snapshot);setLive(undefined);break;}
            await new Promise(resolve=>window.setTimeout(resolve,110));
          }
        }
      } catch {setProblem("The saved conversation is temporarily unavailable.");}
      generation.current=null;
      setBusy(false);
    }
  }

  async function approve(id:number,allowed:boolean) {
    try {
      const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({approval:id,approve:allowed})});
      const data=await response.json();
      if (!response.ok) {setProblem(data.error);return;}
      onState(data);setProblem("");
    } catch {setProblem("Jarvis could not update the tool proposal.");}
  }

  const submitPaletteCommand=useEffectEvent((command:string)=>{void generate({text:command});});
  useEffect(()=>{
    if (!initialPrompt) return;
    const timer=window.setTimeout(()=>submitPaletteCommand(initialPrompt),0);
    return ()=>window.clearTimeout(timer);
  },[initialPrompt]);

  const messages=[...state.messages.filter(message=>message.id!==live?.answer.id && message.id!==live?.user?.id),...(live?.user ? [live.user] : []),...(live ? [live.answer] : [])];
  const choices=draft.startsWith("/") && !draft.includes(" ") ? commands.filter(([entry])=>entry.startsWith(draft)) : [];
  return <div className="view">
    <div className="glass chat-window">
      <div className="chat-feed" ref={feed} aria-label="Conversation" role="log" aria-live={busy?"off":"polite"}
        onScroll={event=>{const node=event.currentTarget;keepEnd.current=node.scrollHeight-node.scrollTop-node.clientHeight<88;}}>
        {messages.map(message=>message.role==="user"
          ? <div key={message.id} className="bubble user-bubble">{message.text}</div>
          : <div className="glass bubble assistant-bubble" key={message.id} data-message-status={message.status}>
            <Orb/><div className="message-text">
              {message.text ? <div className="chat-markdown"><Markdown skipHtml remarkPlugins={[gfm]}
                components={{a:({children,href})=>href && /^\/(?![\/\\])/.test(href) ? <a href={href}>{children}</a> : <span>{children}</span>,
                  img:({alt})=><span>{alt}</span>}}>{message.text}</Markdown></div> : message.status==="running" ? <span className="typing-indicator" aria-hidden="true">•••</span> : null}
              {message.tools?.map(tool=><div className="tool-result" key={tool.id}>
                <span className={`tool-pill tool-${tool.status}`}><Icon name={tool.status==="done"?"check":tool.status==="proposed"?"sparkle":"close"} size={13}/>
                  {tool.status==="proposed" ? `Approval required · ${tool.receipt}` : tool.receipt}</span>
                {tool.status==="proposed" && <div className="control-group">
                  <Button className="compact" disabled={message.status==="running"} onClick={()=>void approve(tool.id,true)}>Approve Action</Button>
                  <Button className="compact" disabled={message.status==="running"} onClick={()=>void approve(tool.id,false)}>Decline</Button>
                </div>}
              </div>)}
              {message.plan && <>
                <ul className="plan">{message.plan.map(block=><li key={`${block.time}-${block.title}`}><Emblem icon="check"/><span><b>{timeLabel(block.time)}</b> · {block.title}</span></li>)}</ul>
                <div className="plan-actions"><Button icon="calendar" className="tint" disabled={message.status==="running"}
                  onClick={()=>message.added ? navigate("today",{day:message.day!}) : void save({type:"addPlan",id:message.id})}>
                  {message.added ? "View In Calendar" : "Add To Calendar"}</Button>
                  {message.day && <small>{dayLabel(message.day,{weekday:"short",month:"short",day:"numeric"})}</small>}
                </div>
              </>}
              <ChatWeather text={message.text}/>
              {message.status && message.status!=="running" && <div className="reply-actions">
                <IconButton icon="activity" label={`Regenerate reply ${message.id}`} disabled={busy} onClick={()=>void generate({regenerate:message.id})}/>
                {message.status==="stopped" && <div><small>Generation stopped</small><small>Completed changes stay saved.</small></div>}
              </div>}
            </div>
          </div>)}
      </div>
      {choices.length>0 && <div className="slash-menu" aria-label="Slash commands">
        {choices.map(([command,label])=><Button className="compact" key={command} onClick={()=>{setDraft(command);box.current?.focus();}}>{command} · {label}</Button>)}
      </div>}
      <form className="composer" onSubmit={event=>{event.preventDefault();void generate({text:draft.trim()});}}>
        <input ref={box} aria-label="Message to Jarvis" placeholder="Type a message…" value={draft} maxLength={4000} onChange={event=>setDraft(event.target.value)}/>
        <IconButton icon="mic" label={voice.listening?"Stop listening":"Listen for Hey Jarvis"} aria-pressed={voice.listening} onClick={()=>void voice.listen()}/>
        {busy ? <IconButton icon="close" label="Stop generating" title="Stop generating. Completed changes stay saved." onClick={()=>generation.current?.abort()}/> :
          <IconButton className="solid" icon="send" label="Send message to Jarvis" type="submit" disabled={!draft.trim()}/>}
      </form>
      {busy && <span className={progress && !live?.answer.text ? "hint" : "sr-only"} role="status">{progress || "Jarvis is generating a reply."}</span>}
      {voice.message && <p className="hint voice-status" role="status">{voice.message}</p>}
      {problem && <p className="form-error" role="alert">{problem}</p>}
    </div>
    <Section title="Episodic Memory">
      <div className="glass list">{state.memories.length ? state.memories.map(memory=><div className="list-row" key={memory.id}
        ref={initialItem===memory.id ? recalled : undefined} data-highlighted={initialItem===memory.id || undefined}>
        <Emblem icon="sparkle"/><div className="row-copy"><p>{memory.text}</p>{!!memory.tags?.length && <small>{memory.tags.join(" · ")} · {Math.round((memory.confidence ?? 1)*100)}%</small>}</div>
        <Button className="compact" aria-pressed={!!memory.hud} onClick={()=>void save({type:"shareMemory",id:memory.id,value:!memory.hud})}>{memory.hud ? "Shared on HUD" : "Share to HUD"}</Button>
      </div>) : <Empty>Tell Jarvis “Remember that …” to save a memory.</Empty>}</div>
    </Section>
  </div>;
}
