"use client";

import { useState } from "react";
import { dayLabel,isDay,monday,shiftDay,timeLabel } from "../lib/dates";
import { demoDay,type State } from "../lib/domain";
import type { Save } from "./home-chat";
import { FileImport,SystemCard } from "./connectors";
import { Button,Emblem,Empty,IconButton,Modal,Orb,Progress,Section,clockTime,hours,whole } from "./ui";

export function Today({state,save,onState,day:initialDay,action}:{state:State;save:Save;onState:(state:State)=>void;day?:string;action?:string}) {
  const [day,setSelectedDay] = useState(initialDay ?? demoDay);
  function setDay(value:string) {
    if (!isDay(value)) return;
    setSelectedDay(value);
    history.replaceState(null,"",`/today?day=${value}`);
  }
  const [adding,setAdding] = useState(action === "add");
  const [importing,setImporting]=useState(false);
  const start = monday(day);
  const week = Array.from({length:7},(_,index) => shiftDay(start,index));
  const events = state.events.filter(event => event.day === day);
  const done = events.filter(event => event.done).length;
  const percent = events.length ? 100*done/events.length : 0;
  const isToday = day === state.today || day === demoDay;
  return <div className="view">
    <section className="glass week-panel" aria-label="Week navigation">
      <div className="week-nav">
        <strong>{dayLabel(day,{month:"long",year:"numeric"})}</strong>
        <div className="control-group">
          <Button className="compact" onClick={() => setDay(state.today)}>This Week</Button>
          <IconButton icon="left" label="Previous week" onClick={() => setDay(shiftDay(day,-7))}/>
          <IconButton icon="right" label="Next week" onClick={() => setDay(shiftDay(day,7))}/>
        </div>
      </div>
      <div className="week-strip">{week.map(date => <button type="button" key={date} aria-pressed={day===date} aria-label={dayLabel(date,{weekday:"long",month:"long",day:"numeric"})} onClick={() => setDay(date)}>
        <span>{dayLabel(date,{weekday:"short"})}</span><strong>{Number(date.slice(8))}</strong>
      </button>)}</div>
    </section>
    <Section title={isToday ? "Today’s Schedule" : dayLabel(day,{weekday:"long",month:"short",day:"numeric"})}
      className="glass padded-section" action={<Button icon="plus" className="tint" onClick={() => setAdding(true)}>Add Task</Button>}>
      <div className="inner-list">
        {events.length ? events.map(event => <div className="list-row schedule-row" key={event.id}>
          <Emblem icon={event.icon}/><p className="row-copy">{event.title}</p><time>{timeLabel(event.time)}</time>
          <div className="control-group">
            <IconButton icon={event.done ? "done" : "check"} label={`${event.done ? "Reopen" : "Complete"} ${event.title}`}
              aria-pressed={!!event.done} onClick={() => void save({type:"completeEvent",id:event.id,value:!event.done})}/>
            <IconButton icon="trash" label={`Delete ${event.title}`} onClick={() => void save({type:"deleteEvent",id:event.id})}/>
          </div>
        </div>) : <Empty>No tasks are scheduled for this day.</Empty>}
      </div>
    </Section>
    <Section title={isToday ? "Today’s Focus" : "Daily Focus"} className="glass padded-section">
      <div className="focus-card">
        <Emblem icon="sparkle"/><div><strong>Stay Consistent. Progress Compounds.</strong><Progress value={percent} label="Task completion"/>
          <small>{done} of {events.length} tasks completed</small></div>
      </div>
    </Section>
    <div className="control-group connector-controls">
      <Button icon="plus" onClick={()=>setImporting(true)}>Import Calendar</Button>
      <a className="button" href="/api/connectors?kind=calendar" download>Export Calendar (.ics)</a>
    </div>
    {importing && <FileImport kind="calendar" onState={onState} onClose={()=>setImporting(false)}/>}
    {adding && <Modal title="Add Task" onClose={() => setAdding(false)}>
      <form className="form" onSubmit={async event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const nextDay = String(fields.get("day"));
        if (await save({type:"addEvent",title:String(fields.get("title")),day:nextDay,time:String(fields.get("time"))})) {
          setDay(nextDay);setAdding(false);
        }
      }}>
        <label>Task name<input name="title" required maxLength={100} placeholder="What are you planning?"/></label>
        <div className="field-grid"><label>Date<input name="day" type="date" defaultValue={day} required/></label><label>Time<input name="time" type="time" defaultValue="09:00" required/></label></div>
        <Button className="tint" icon="plus" type="submit">Save Task</Button>
      </form>
    </Modal>}
  </div>;
}

const deviceStates: Record<string,[string,string,string]> = {
  lights:["light","On","Off"],security:["shield","Armed","Disarmed"],music:["music","Playing","Paused"],
  door:["lock","Locked","Unlocked"],garage:["garage","Closed","Open"],
};

export function SmartHome({state,save}:{state:State;save:Save}) {
  const devices = Object.fromEntries(state.devices.map(device => [device.id,device]));
  const temp = devices.thermostat.value;
  const alert = state.hud.cards.find(card => card.kind === "home")!;
  const switchFor = (id:"lights"|"security"|"music"|"door"|"garage",mini=false) => {
    const device = devices[id];
    const [icon,on,off] = deviceStates[id];
    return <button className={`glass device ${mini ? "device-mini" : ""}`} type="button" aria-pressed={!!device.value}
      aria-label={`Toggle ${device.name}`} onClick={() => void save({type:"device",id,value:Number(!device.value)})}>
      <Emblem icon={icon}/><span><strong>{device.name}</strong><small>{device.value ? on : off}</small></span>
      {mini && <span className={`switch ${device.value ? "on" : ""}`} aria-hidden="true"/>}
    </button>;
  };
  const thermostat = (mini:boolean) => <div className={`glass device thermostat ${mini ? "device-mini" : ""}`}>
    <Emblem icon={mini ? "ac" : "thermometer"}/><span><strong>{mini ? "A/C" : "Thermostat"}</strong><small>{temp}°</small></span>
    <div className="control-group">
      <IconButton icon="minus" label={mini ? "Lower A/C temperature" : "Lower thermostat"} disabled={temp<=50} onClick={() => void save({type:"device",id:"thermostat",value:temp-1})}/>
      <IconButton icon="plus" label={mini ? "Raise A/C temperature" : "Raise thermostat"} disabled={temp>=90} onClick={() => void save({type:"device",id:"thermostat",value:temp+1})}/>
    </div>
  </div>;
  return <div className="view">
    <div className="home-banner"><Orb/><div><strong>Good Morning.</strong><p>How Can I Help You Today?</p></div></div>
    <div className="device-grid">{switchFor("lights")}{thermostat(false)}{switchFor("security")}{switchFor("music")}</div>
    <Section title="Home Overview">
      <div className="glass health-banner"><Emblem icon="shield"/><div><strong>{alert.urgent ? "Check Your Home" : "Everything Is Good!"}</strong><p>{alert.urgent ? alert.detail : "All Systems Running Smoothly."}</p></div><span className="tag">Local devices</span></div>
      <div className="details-grid">{switchFor("door",true)}{thermostat(true)}{switchFor("garage",true)}</div>
      <button type="button" className="glass device device-mini device-wide" aria-pressed={!!devices.lights.value}
        aria-label="Toggle all lights" onClick={() => void save({type:"device",id:"lights",value:Number(!devices.lights.value)})}>
        <Emblem icon="light"/><span><strong>Lights</strong><small>{devices.lights.value ? "On" : "Off"}</small></span>
        <span className={`switch ${devices.lights.value ? "on" : ""}`} aria-hidden="true"/>
      </button>
    </Section>
    <SystemCard/>
  </div>;
}

const workoutKinds = ["Run","Strength","Yoga","Walk","Other"] as const;
const workoutIcon:Record<string,string> = {Run:"steps",Strength:"dumbbell",Yoga:"activity",Walk:"steps",Other:"activity",Imported:"radio"};

export function Fitness({state,save,action}:{state:State;save:Save;action?:string}) {
  const [adding,setAdding] = useState(action === "log");
  const {metrics} = state;
  const ring = Math.min(100,metrics.steps/100);
  const cards = [["fire","Calories",whole(metrics.calories)],["drop","Active",hours(metrics.minutes)],["pin","Distance",`${Number(metrics.miles.toFixed(2))} mi`]];
  return <div className="view">
    <section className="glass fitness-hero" aria-label="Today’s activity">
      <div className="step-ring">
        <svg viewBox="0 0 140 140" aria-hidden="true">
          <defs><linearGradient id="step-gradient" x2="1" y2="1"><stop stopColor="#38BDF8"/><stop offset="1" stopColor="#0284C7"/></linearGradient></defs>
          <circle className="ring-track" cx="70" cy="70" r="59"/>
          <circle className="ring-value" cx="70" cy="70" r="59" pathLength="100" strokeDasharray={`${ring} 100`} stroke="url(#step-gradient)"/>
        </svg>
        <div><strong>{whole(metrics.steps)}</strong><small>Steps today</small></div>
      </div>
      <div className="metric-grid">{cards.map(([icon,label,value]) => <div className="glass metric-card" key={label}><Emblem icon={icon}/><div><span>{label}</span><strong>{value}</strong></div></div>)}</div>
    </section>
    <Section title="Workout Progress">
      <div className="metric-grid">
        {[["steps","Steps",whole(metrics.steps),"/ 10,000"],["fire","Calories",whole(metrics.calories),"/ 2,000"],["activity","Active",hours(metrics.minutes),"/ 16 hr"]].map(([icon,label,value,target]) =>
          <div className="glass metric-card workout-target" key={label}><Emblem icon={icon}/><div><span>{label}</span><strong>{value}</strong><small>{target}</small></div></div>)}
      </div>
    </Section>
    <Section title="Recent Activity" action={<Button icon="plus" className="tint" onClick={() => setAdding(true)}>Log Workout</Button>}>
      <div className="glass list">{state.workouts.length ? state.workouts.map(workout => <div className="list-row" key={workout.id}>
        <Emblem icon={workoutIcon[workout.kind]}/><div className="row-copy"><strong>{workout.title}</strong><small>{workout.miles ? `${workout.miles} mi · ` : ""}{workout.minutes} min</small></div>
        <time>{workout.day === state.today ? timeLabel(workout.time) : workout.day === shiftDay(state.today,-1) ? "Yesterday" : dayLabel(workout.day,{month:"short",day:"numeric"})}</time>
      </div>) : <Empty>No workouts logged.</Empty>}</div>
    </Section>
    {adding && <Modal title="Log Workout" onClose={() => setAdding(false)}>
      <form className="form" onSubmit={async event => {
        event.preventDefault();const fields = new FormData(event.currentTarget);
        const workout = {title:String(fields.get("title")),kind:String(fields.get("kind")) as typeof workoutKinds[number],day:String(fields.get("day")),time:String(fields.get("time")),minutes:Number(fields.get("minutes")),steps:Number(fields.get("steps")),calories:Number(fields.get("calories")),miles:Number(fields.get("miles"))};
        if (await save({type:"workout",workout})) setAdding(false);
      }}>
        <label>Workout name<input name="title" required maxLength={100} placeholder="Evening walk"/></label>
        <label>Workout type<select name="kind">{workoutKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
        <div className="field-grid"><label>Date<input name="day" type="date" defaultValue={state.today} required/></label>
          <label>Time<input name="time" type="time" defaultValue={clockTime()} required/></label>
          <label>Duration (min)<input name="minutes" type="number" min="1" max="1440" defaultValue="30" required/></label>
          <label>Steps<input name="steps" type="number" min="0" max="100000" defaultValue="0" required/></label>
          <label>Calories<input name="calories" type="number" min="0" max="10000" defaultValue="0" required/></label>
          <label>Distance (mi)<input name="miles" type="number" min="0" max="200" step="0.01" defaultValue="0" required/></label></div>
        <Button type="submit" className="tint" icon="check">Save Workout</Button>
      </form>
    </Modal>}
  </div>;
}
