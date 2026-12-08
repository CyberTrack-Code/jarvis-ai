"use client";

import { useState } from "react";
import { weatherConditions,type State } from "../lib/domain";
import type { Mutation } from "../lib/validation";
import type { Navigate } from "./navigation";
import { Emblem,Icon,Section,Tile,hours,whole } from "./ui";
import { BriefingCard } from "./briefing";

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

export function ChatWeather({text}:{text:string}) {
  const reading = /^Your local weather snapshot is (-?\d+)° and (.+)\.$/.exec(text);
  const condition = weatherConditions.find(value => value.toLowerCase()===reading?.[2]);
  return reading && condition ? <Weather weather={{degrees:Number(reading[1]),condition,observed:"Saved in this conversation"}}/> : null;
}

export function Home({state,navigate}:{state:State;navigate:Navigate}) {
  const {metrics,bridges} = state;
  const [open,setOpen]=useState(false);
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
    <BriefingCard brief={state.briefing} open={open} onOpen={()=>setOpen(value=>!value)}/>
  </div>;
}
