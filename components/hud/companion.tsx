"use client";

import { useEffect,useRef,useState } from "react";
import type { Briefing } from "../../lib/briefing";
import type { HudPayload } from "../../lib/domain";
import { sse } from "../../lib/agent/wire";
import { BriefingDetails } from "../briefing";
import type { SystemStatus } from "../connectors";
import { Button,Filters,Icon,IconButton,Orb } from "../ui";
import { speakLocal,stopSpeech,useVoice } from "../voice";

const icons={event:"calendar",memory:"sparkle",home:"shield",notice:"bell"};
const modes=["Minimal Eye-Line","Navigation / Schedule","Briefing"] as const;
type Mode=typeof modes[number];

export function Hud({payload,brief,onExit}:{payload:HudPayload;brief:Briefing;onExit:()=>void}) {
  const [mode,setMode]=useState<Mode>("Minimal Eye-Line");
  const [live,setLive]=useState({hud:payload,brief});
  const [system,setSystem]=useState<SystemStatus>();
  const [draft,setDraft]=useState("");
  const [reply,setReply]=useState("");
  const [busy,setBusy]=useState(false);
  const [speak,setSpeak]=useState(false);
  const [status,setStatus]=useState("");
  const active=useRef<AbortController|null>(null);
  const voice=useVoice(setDraft,false);
  useEffect(()=>{
    const eventSource=new EventSource("/api/briefing?stream=1");
    eventSource.addEventListener("overview",event=>{
      const snapshot=JSON.parse(event.data);
      setLive({hud:snapshot.hud,brief:snapshot.brief});setSystem(snapshot.system);
    });
    return ()=>{eventSource.close();active.current?.abort();stopSpeech();};
  },[]);
  async function send() {
    if (!draft.trim() || active.current) return;
    const abort=new AbortController();active.current=abort;
    setBusy(true);setStatus("");setReply("");
    let answer="";
    try {
      const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},signal:abort.signal,body:JSON.stringify({run:crypto.randomUUID(),text:draft.trim()})});
      if (!response.ok || !response.body) throw new Error();
      setDraft("");
      for await (const frame of sse(response.body)) {
        const data=JSON.parse(frame.data);
        if (frame.event==="delta") {
          answer+=data.text;setReply(answer);
          setStatus(previous=>previous.startsWith("Waiting")?"":previous);
        }
        if (frame.event==="progress") setStatus(data.text);
        if (frame.event==="tool" && data.status==="proposed") setStatus("Open Chat to review the proposed action.");
        if (frame.event==="problem") setStatus(data.text);
      }
      if (speak && answer && !await speakLocal(answer)) setStatus("A locally installed TTS voice is required.");
    } catch {if (!abort.signal.aborted) setStatus("Jarvis couldn’t finish the HUD request.");}
    finally {active.current=null;setBusy(false);}
  }
  const cards=mode==="Navigation / Schedule" ? live.hud.cards.filter(item=>item.kind==="event" || item.kind==="notice") : live.hud.cards;
  return <div className="hud-shell">
    <header><div><Orb/><span>Jarvis<span className="hud-mark"> HUD</span></span></div><Button icon="back" onClick={onExit}>Exit HUD</Button></header>
    <main id="main-content" className="hud-view">
      <h1>Glasses HUD</h1>
      <Filters options={modes} value={mode} onSelect={setMode} label="HUD layout"/>
      {mode==="Briefing" ? <div className="hud-brief"><h2>{live.brief.period} Briefing</h2><BriefingDetails brief={live.brief}/></div> :
        <div className="hud-cards">{cards.map(card=><article key={card.kind} className={card.urgent?"urgent":""}>
          <Icon name={icons[card.kind]}/><div><h2>{card.label}</h2><p>{card.detail}</p></div>
        </article>)}</div>}
      {system && <p className="hud-system" aria-label="Computer status">
        CPU {system.cpu}% · RAM {system.ram}% · {system.battery===null?system.power:`Battery ${system.battery}%`} · {system.audio}
      </p>}
      <form className="composer hud-composer" onSubmit={event=>{event.preventDefault();void send();}}>
        <input value={draft} onChange={event=>setDraft(event.target.value)} placeholder="Ask Jarvis…" aria-label="HUD command" maxLength={2000}/>
        <IconButton icon="mic" label={voice.listening?"Stop HUD listening":"HUD microphone"} onClick={()=>void voice.listen()}/>
        {busy ? <IconButton icon="close" label="Stop HUD response" onClick={()=>{active.current?.abort();setStatus("Reply stopped. Completed changes stay saved.");}}/> :
          <IconButton icon="send" label="Send HUD command" type="submit" disabled={!draft.trim()}/>}
      </form>
      <div className="control-group"><Button icon="music" aria-pressed={speak} onClick={()=>setSpeak(value=>!value)}>{speak?"Voice replies on":"Voice replies off"}</Button>
        {reply && <Button icon="music" onClick={async()=>{if (!await speakLocal(reply)) setStatus("A locally installed TTS voice is required.");}}>Speak Reply</Button>}
      </div>
      {reply && <p className="hud-reply" aria-live={busy?"off":"polite"}>{reply}</p>}
      {(status || voice.message) && <p className="hud-system" role="status">{status || voice.message}</p>}
    </main>
  </div>;
}
