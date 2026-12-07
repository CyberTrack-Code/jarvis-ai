"use client";

import { useEffect,useRef,useState,type FormEvent } from "react";
import { dayLabel,timeLabel } from "../lib/dates";
import { weatherConditions,type State } from "../lib/domain";
import type { Mutation } from "../lib/validation";
import type { Navigate } from "./navigation";
import { Button,Emblem,Empty,Icon,IconButton,Orb,Section,Tile,hours,whole } from "./ui";

export type Save = (mutation:Mutation)=>Promise<boolean>;

const bridgeIcons: Record<string,[string,string]> = {
  Oura:["radio","oura"],Health:["heart","health"],Fitness:["activity","fitness"],
  "Cal AI":["sparkle","cal"],Quizlet:["book","quizlet"],"Cash App":["dollar","cash"],
};

export function Weather({weather,className=""}:{weather:State["weather"];className?:string}) {
  const icon = {Sunny:"sun","Partly cloudy":"cloudSun",Cloudy:"cloud",Rain:"rain",Snow:"snow"}[weather.condition] ?? "sun";
  return <div className={`weather ${className}`} title={`Weather snapshot · ${weather.observed}`}>
    <Icon name={icon} size={45}/><div><strong>{weather.degrees}°</strong><small>{weather.condition}</small></div>
  </div>;
}

function ChatWeather({text}:{text:string}) {
  const reading = /^Your local weather snapshot is (-?\d+)° and (.+)\.$/.exec(text);
  const condition = weatherConditions.find(value => value.toLowerCase()===reading?.[2]);
  return reading && condition ? <Weather weather={{degrees:Number(reading[1]),condition,observed:"Saved in this conversation"}}/> : null;
}

export function Home({state,navigate}:{state:State;navigate:Navigate}) {
  const {metrics,bridges} = state;
  return <div className="view home-view">
    <Section title="Today At A Glance" action={<button className="text-button" onClick={() => navigate("fitness")}>View fitness <Icon name="right" size={14}/></button>}>
      <div className="metric-grid">
        {([["steps","Steps",whole(metrics.steps)],["fire","Calories",whole(metrics.calories)],["activity","Active",hours(metrics.minutes)]]).map(([icon,label,value]) =>
          <div className="glass metric-card" key={label}><Emblem icon={icon}/><div><span>{label}</span><strong>{value}</strong></div></div>)}
      </div>
    </Section>
    <Section title="Quick Actions">
      <div className="quick-grid home-quick">
        <Tile icon="bot" label="Ask Jarvis" onClick={() => navigate("chat")}/>
        <Tile icon="calendar" label="Open Calendar" onClick={() => navigate("today")}/>
        <Tile icon="done" label="Add Task" onClick={() => navigate("today",{ day:state.today,action:"add" })}/>
        <Tile icon="activity" label="Start Workout" onClick={() => navigate("fitness",{action:"log"})}/>
        <Tile icon="chat" label="Message" onClick={() => navigate("relationships",{action:"Message draft"})}/>
      </div>
    </Section>
    <button className="dream-banner" onClick={() => navigate("goals")}>
      <Emblem icon="mountain"/><span><strong>Small Steps. Big Dreams.</strong><small>You’re Doing Great.</small></span><span className="banner-arrow"><Icon name="arrow"/></span>
    </button>
    <Section title="Connected Apps" className="glass bridge-panel">
      <div className="bridge-grid">
        {bridges.map(bridge => {
          const [icon,tone] = bridgeIcons[bridge.name];
          return <button className="bridge" key={bridge.name} onClick={() => navigate("settings",{ action:bridge.name })}>
            <Emblem icon={icon} tone={tone}/><strong>{bridge.name}</strong><small>{bridge.records ? `${bridge.records} imported` : "Local bridge"}</small>
          </button>;
        })}
        <button className="bridge" onClick={() => navigate("settings")}><Emblem icon="plus"/><strong>More</strong><small>Manage</small></button>
      </div>
    </Section>
  </div>;
}

interface LocalRecognition extends EventTarget {
  lang:string;
  processLocally:boolean;
  continuous:boolean;
  interimResults:boolean;
  onresult:((event:{resultIndex:number;results:ArrayLike<ArrayLike<{transcript:string}>>})=>void) | null;
  onerror:((event:{error:string})=>void) | null;
  onend:(()=>void) | null;
  start():void;
  abort():void;
}
type Recognition = (new ()=>LocalRecognition) & {
  available?:(options:{langs:string[];processLocally:boolean})=>Promise<string>;
};

export function Chat({state,save,navigate,initialItem}:{state:State;save:Save;navigate:Navigate;initialItem?:number}) {
  const [draft,setDraft] = useState("");
  const [voice,setVoice] = useState("");
  const [listening,setListening] = useState(false);
  const [pending,setPending] = useState(false);
  const recognition = useRef<LocalRecognition | null>(null);
  const feed = useRef<HTMLDivElement>(null);
  const recalled = useRef<HTMLDivElement>(null);

  useEffect(() => () => { recognition.current?.abort(); },[]);
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  },[state.messages.length]);
  useEffect(() => {
    if (initialItem) recalled.current?.scrollIntoView({block:"center"});
  },[initialItem]);

  async function send(value:string) {
    if (!value.trim() || pending) return;
    setPending(true);
    if (await save({type:"chat",text:value.trim()})) setDraft("");
    setPending(false);
  }

  async function startVoice() {
    if (listening) { recognition.current?.abort(); return; }
    const browser = window as Window & { SpeechRecognition?:Recognition; webkitSpeechRecognition?:Recognition };
    const Engine = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    try {
      if (!Engine?.available || await Engine.available({langs:["en-US"],processLocally:true}) !== "available") {
        setVoice("On-device English recognition needs a browser with its speech language pack installed.");
        return;
      }
      const speech = new Engine();
      recognition.current = speech;
      speech.lang = "en-US";
      speech.processLocally = true;
      speech.continuous = true;
      speech.interimResults = false;
      let awake = false;
      speech.onresult = event => {
        for (let index = event.resultIndex; index < event.results.length; index++) {
          const words = event.results[index][0].transcript.trim();
          const wake = /^hey[\s,]+jarvis\b[\s,:.!-]*/i.exec(words);
          if (!wake && !awake) continue;
          const command = wake ? words.slice(wake[0].length) : words;
          awake = true;
          if (command) {
            setDraft(command);
            speech.abort();
            setVoice("Voice command ready to review and send.");
            break;
          }
          setVoice("Listening for your command…");
        }
      };
      speech.onerror = event => { if (event.error !== "aborted") setVoice("Local recognition could not use the microphone."); };
      speech.onend = () => setListening(false);
      speech.start();
      setListening(true);
      setVoice("Say “Hey Jarvis” followed by your command.");
    } catch {
      recognition.current?.abort();
      setListening(false);
      setVoice("Local recognition is unavailable.");
    }
  }

  function submit(event:FormEvent) {
    event.preventDefault();
    void send(draft);
  }

  return <div className="view">
    <div className="glass chat-window">
      <div className="chat-feed" ref={feed} aria-label="Conversation" aria-live="polite" role="log">
        {state.messages.map(message => message.role === "user"
          ? <div key={message.id} className="bubble user-bubble">{message.text}</div>
          : <div className="glass bubble assistant-bubble" key={message.id}>
            <Orb/><div className="message-text"><strong>{message.text}</strong>
              {message.plan && <>
                <ul className="plan">{message.plan.map(block => <li key={`${block.time}-${block.title}`}><Emblem icon="check"/><span><b>{timeLabel(block.time)}</b> · {block.title}</span></li>)}</ul>
                <div className="plan-actions">
                  <Button icon="calendar" className="tint" onClick={() => message.added
                    ? navigate("today",{day:message.day!})
                    : void save({type:"addPlan",id:message.id})}>{message.added ? "View In Calendar" : "Add To Calendar"}</Button>
                  {message.day && <small>{dayLabel(message.day,{weekday:"short",month:"short",day:"numeric"})}</small>}
                </div>
              </>}
              <ChatWeather text={message.text}/>
            </div>
          </div>)}
        {pending && <div className="bubble assistant-bubble" role="status">Jarvis is thinking…</div>}
      </div>
      <form className="composer" onSubmit={submit}>
        <input aria-label="Message to Jarvis" placeholder="Type a message…" value={draft} maxLength={1000} onChange={event => setDraft(event.target.value)}/>
        <IconButton icon="mic" label={listening ? "Stop listening" : "Listen for Hey Jarvis"} aria-pressed={listening} onClick={() => void startVoice()}/>
        <IconButton className="solid" icon="send" label="Send message to Jarvis" type="submit" disabled={pending || !draft.trim()}/>
      </form>
      {voice && <p className="hint voice-status" role="status">{voice}</p>}
    </div>
    <Section title="Episodic Memory">
      <div className="glass list">
        {state.memories.length ? state.memories.map(memory => <div className="list-row" key={memory.id} ref={initialItem===memory.id ? recalled : undefined} data-highlighted={initialItem===memory.id || undefined}>
          <Emblem icon="sparkle"/><p className="row-copy">{memory.text}</p>
          <Button className="compact" aria-pressed={!!memory.hud} onClick={() => void save({type:"shareMemory",id:memory.id,value:!memory.hud})}>{memory.hud ? "Shared on HUD" : "Share to HUD"}</Button>
        </div>) : <Empty>Tell Jarvis “Remember that …” to save a memory.</Empty>}
      </div>
    </Section>
  </div>;
}
