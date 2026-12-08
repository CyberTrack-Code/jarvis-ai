"use client";

import { useEffect,useRef,useState } from "react";
import { demoDay,type State } from "../lib/domain";
import { isDay } from "../lib/dates";
import { recall } from "../lib/memory/semantic";
import type { Mutation } from "../lib/validation";
import { Fitness,SmartHome,Today } from "./daily";
import { Home,Weather } from "./home-chat";
import { Chat } from "./chat";
import { Money } from "./money";
import { type Navigate,type View,viewKeys,views } from "./navigation";
import { ProgressView } from "./progress-views";
import { Settings } from "./settings-hud";
import { Hud } from "./hud/companion";
import { Notifications,Relationships } from "./social";
import { ActionError,Button,Emblem,Icon,IconButton,Modal,Orb } from "./ui";

type Route = {view:View; day?:string; action?:string; item?:number; version:number; prompt?:string};
const hrefFor = (view:View,day?:string) => view==="home" ? "/" : view==="today" && day ? `/today?day=${day}` : `/${view}`;

export function Shell({initial,initialView,initialDay}:{initial:State;initialView:View;initialDay?:string}) {
  const [state,setState] = useState(initial);
  const [route,setRoute] = useState<Route>({view:initialView,day:initialDay,version:0});
  const [menu,setMenu] = useState(false);
  const [query,setQuery] = useState("");
  const [searchOpen,setSearchOpen] = useState(false);
  const [highlight,setHighlight] = useState(0);
  const [feedback,setFeedback] = useState<{text:string;error:boolean}>();
  const [saving,setSaving] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const saveLock = useRef(false);
  const [returnView,setReturnView] = useState<View>("home");
  const {view} = route;
  const current = views[view];
  const unread = state.notifications.filter(item => !item.read).length;

  const navigate:Navigate = (next,options={}) => {
    if (next==="hud" && view!=="hud") setReturnView(view);
    const href = hrefFor(next,options.day);
    if (href!==location.pathname+location.search) history.pushState(null,"",href);
    setRoute(previous => ({view:next,...options,version:previous.version+1}));
    setMenu(false);setSearchOpen(false);setQuery("");setFeedback(undefined);
    document.getElementById("work-area")?.scrollTo({top:0,behavior:"instant"});
    window.scrollTo({top:0,behavior:"instant"});
  };

  useEffect(() => {
    const pop = () => {
      const path = location.pathname.split("/")[1];
      const next = path && Object.hasOwn(views,path) ? path as View : "home";
      const day = new URLSearchParams(location.search).get("day");
      setRoute(previous => ({view:next,day:next==="today" && isDay(day) ? day : undefined,version:previous.version+1}));
      setQuery("");setSearchOpen(false);setMenu(false);
    };
    const shortcuts = (event:KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase()==="k") {
        event.preventDefault();setSearchOpen(open=>!open);
      }
      if (event.key==="Escape") setSearchOpen(false);
    };
    window.addEventListener("popstate",pop);
    window.addEventListener("keydown",shortcuts);
    return () => {window.removeEventListener("popstate",pop);window.removeEventListener("keydown",shortcuts);};
  },[]);

  useEffect(() => {
    if (!feedback || feedback.error) return;
    const timeout = window.setTimeout(() => setFeedback(undefined),2400);
    return () => window.clearTimeout(timeout);
  },[feedback]);

  useEffect(() => {
    if (view!=="home") return;
    const abort = new AbortController();
    const poll = async () => {
      try {
        const response = await fetch("/api/connectors?kind=weather",{signal:abort.signal,cache:"no-store"});
        if (response.ok) {
          const weather:State["weather"] = await response.json();
          if (!abort.signal.aborted) setState(existing => ({...existing,weather}));
        }
      } catch {
        // Preserve the most recent observation.
      }
    };
    const source=new EventSource("/api/briefing?stream=1");
    source.addEventListener("overview",event=>{
      const brief:State["briefing"]=JSON.parse(event.data).brief;
      setState(existing=>JSON.stringify(existing.briefing)===JSON.stringify(brief) ? existing : {...existing,briefing:brief});
    });
    const interval=window.setInterval(()=>void poll(),60000);
    void poll();
    return () => {abort.abort();source.close();window.clearInterval(interval);};
  },[view]);

  async function save(mutation:Mutation) {
    if (saveLock.current) return false;
    saveLock.current = true;setSaving(true);
    try {
      const response = await fetch("/api/workstation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(mutation)});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Jarvis could not save that change.");
      setState(data);setFeedback({text:"Saved on this workstation",error:false});
      return true;
    } catch (error) {
      setFeedback({text:error instanceof Error ? error.message : "Jarvis could not save that change.",error:true});
      return false;
    } finally {
      saveLock.current = false;setSaving(false);
    }
  }

  const term = query.trim().toLocaleLowerCase();
  const memoryMatch=term && !term.startsWith("/") ? new Set(recall(state.memories,term).map(item=>item.id)) : new Set<number>();
  const matches = [
    ...viewKeys.map(key=>({kind:"Screen",key,title:views[key].label,view:key})),
    ...state.events.map(item => ({kind:"Task",key:item.id,title:item.title,view:"today" as const,day:item.day})),
    ...state.memories.map(item => ({kind:"Memory",key:item.id,title:item.text,view:"chat" as const,item:item.id})),
    ...state.contacts.map(item => ({kind:"Contact",key:item.id,title:item.name,view:"relationships" as const,item:item.id})),
    ...state.projects.map(item => ({kind:"Project",key:item.id,title:item.title,view:"projects" as const,item:item.id})),
  ].filter(item => term ? !term.startsWith("/") && (item.title.toLocaleLowerCase().includes(term) || (item.kind==="Memory" && memoryMatch.has(Number(item.key)))) : item.kind==="Screen").slice(0,12);
  const selectResult = (match:typeof matches[number]) => navigate(match.view,{day:"day" in match ? match.day : undefined,item:"item" in match ? match.item : undefined});
  const ask = () => { if (term) navigate("chat",{prompt:query.trim()}); };
  const palate = searchOpen && <Modal title="Command Palette" onClose={()=>setSearchOpen(false)}>
    <form className="palette-form" onSubmit={event=>{
      event.preventDefault();
      if (highlight<matches.length) selectResult(matches[highlight]);
      else ask();
    }}>
      <input ref={search} data-initial-focus aria-label="Search anything" placeholder="Find a screen, memory, or command…" maxLength={240} value={query}
        onChange={event=>{setQuery(event.target.value);setHighlight(0);}}
        onKeyDown={event=>{
          if (!["ArrowDown","ArrowUp"].includes(event.key)) return;
          event.preventDefault();
          const count=matches.length+Number(!!term);
          if (count) setHighlight(value=>(value+(event.key==="ArrowDown"?1:count-1))%count);
        }}/>
      <div className="palette-results" aria-label="Search results">
        {matches.map((match,index)=><button key={`${match.kind}-${match.key}`} type="button" data-active={highlight===index}
          onMouseEnter={()=>setHighlight(index)} onClick={()=>selectResult(match)}><span>{match.title}</span><small>{match.kind}</small></button>)}
        {term && <button type="button" data-active={highlight===matches.length} onMouseEnter={()=>setHighlight(matches.length)} onClick={ask}>
          <span>Ask Jarvis “{query.trim()}”</span><small>Quick action</small></button>}
      </div>
    </form>
  </Modal>;

  const link = (key:View,mode:"rail"|"dock"|"menu") => <a key={key} href={hrefFor(key)}
    className={`nav-link ${mode}-link`} aria-current={view===key ? "page" : undefined} onClick={event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button!==0) return;
      event.preventDefault();navigate(key);
    }}><Icon name={views[key].icon}/><span>{views[key].label}</span>
    {key==="notifications" && mode==="rail" && unread>0 && <small>{unread}</small>}</a>;

  if (view==="hud") return <><Hud payload={state.hud} brief={state.briefing} onExit={() => navigate(returnView)}/>{palate}</>;

  const dockCurrent = (["today","money","projects","relationships","notifications","smart-home","chat","settings"] as View[]).includes(view) ? view : "today";
  const dock = view==="notifications" ? ["home","notifications"] as const : ["home","fitness","goals",dockCurrent] as const;

  return <ActionError.Provider value={feedback?.error ? feedback.text : ""}><div className="workstation" aria-busy={saving}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="rail">
      <button className="brand" type="button" onClick={() => navigate("home")} aria-label="Jarvis home">
        <span className="brand-mark"><Icon name="grid" size={30}/></span><span>Jarvis<span className="brand-dot">.</span></span>
      </button>
      <nav aria-label="Workspace">{viewKeys.map(key => link(key,"rail"))}</nav>
      <div className="rail-status"><i/><span>Local workstation</span></div>
    </aside>
    <div className="work-area" id="work-area">
      <header className="header">
        <div className="header-top">
          {view==="home" ? <div className="welcome"><div><h1>Good Morning<span>,</span></h1><p>{current.subtitle}</p></div></div> :
            <div className="page-title">{view==="chat" ? <Orb/> : <Emblem icon={current.icon}/>}
              <div><h1>{view==="chat" ? "Jarvis" : current.label}</h1>{current.subtitle && <p>{current.subtitle}</p>}</div>
            </div>}
          <div className="header-controls">
            {view==="home" && <Weather weather={state.weather} className="header-weather"/>}
            <Button icon="glasses" className="hud-toggle" onClick={() => navigate("hud")} aria-label="Meta Glasses HUD Mode">HUD Mode</Button>
            <IconButton icon="bell" label={`Notifications (${unread} unread)`} className="bell-button" onClick={() => navigate("notifications")}/>
          </div>
        </div>
        <button type="button" className="search glass search-launch" aria-label="Open command palette" onClick={()=>setSearchOpen(true)}>
          <Icon name="search" size={19}/><span>Search Anything…</span><kbd>Ctrl K</kbd>
        </button>
      </header>
      <main id="main-content" className={`content screen-${view}`} key={route.version}>
        {view==="home" && <Home state={state} navigate={navigate}/>}
        {view==="chat" && <Chat state={state} save={save} navigate={navigate} initialItem={route.item} initialPrompt={route.prompt} onState={setState}/>}
        {view==="today" && <Today state={state} save={save} onState={setState} day={route.day ?? demoDay} action={route.action}/>}
        {view==="fitness" && <Fitness state={state} save={save} action={route.action}/>}
        {view==="money" && <Money state={state} save={save} onState={setState}/>}
        {view==="projects" && <ProgressView kind="projects" state={state} save={save} navigate={navigate} initialItem={route.item}/>}
        {view==="goals" && <ProgressView kind="goals" state={state} save={save} navigate={navigate} initialItem={route.item}/>}
        {view==="relationships" && <Relationships state={state} save={save} navigate={navigate} initialAction={route.action} initialItem={route.item}/>}
        {view==="smart-home" && <SmartHome state={state} save={save}/>}
        {view==="notifications" && <Notifications state={state} save={save} navigate={navigate}/>}
        {view==="settings" && <Settings state={state} save={save} onState={setState} initialAction={route.action}/>}
      </main>
    </div>
    <nav className="glass dock" aria-label="Mobile workspace">
      {dock.map(key => link(key,"dock"))}
      <button type="button" className="nav-link dock-link" aria-expanded={menu} onClick={() => setMenu(true)}><Icon name="more"/><span>More</span></button>
    </nav>
    {menu && <Modal title="Workspace" onClose={() => setMenu(false)}><nav className="menu-links" aria-label="All screens">{viewKeys.map(key => link(key,"menu"))}</nav></Modal>}
    {palate}
    {feedback && <div className={`glass toast ${feedback.error ? "toast-error" : ""}`} role={feedback.error ? "alert" : "status"}><Emblem icon={feedback.error ? "bell" : "check"}/>{feedback.text}<IconButton icon="close" label="Dismiss message" onClick={() => setFeedback(undefined)}/></div>}
  </div></ActionError.Provider>;
}
