"use client";

import { useState } from "react";
import { bridges,weatherConditions,type HudPayload,type State } from "../lib/domain";
import type { Save } from "./home-chat";
import { Button,Emblem,Icon,Modal,Orb,Section } from "./ui";

const hudIcons = {event:"calendar",memory:"sparkle",home:"shield",notice:"bell"};

export function Hud({payload,onExit}:{payload:HudPayload;onExit:()=>void}) {
  return <div className="hud-shell">
    <header><div><Orb/><span>Jarvis<span className="hud-mark"> HUD</span></span></div><Button icon="back" onClick={onExit}>Exit HUD</Button></header>
    <main id="main-content" className="hud-view">
      <h1>Glasses HUD</h1>
      <div className="hud-cards">{payload.cards.map(card => <article key={card.kind} className={card.urgent?"urgent":""}>
        <Icon name={hudIcons[card.kind]}/><div><h2>{card.label}</h2><p>{card.detail}</p></div>
      </article>)}</div>
    </main>
  </div>;
}

const importExamples: Record<string,unknown> = {
  Quizlet:{memories:["Review the vocabulary cards in the evening."]},
  "Cash App":{transactions:[{title:"Cash App purchase",day:"2026-06-24",category:"Wants",cents:450,kind:"expense"}]},
  activity:{workouts:[{title:"Activity export",kind:"Imported",day:"2026-06-24",time:"18:30",minutes:30,steps:1800,calories:150,miles:1}]},
};
type Provider = typeof bridges[number];

export function Settings({state,save,initialAction}:{state:State;save:Save;initialAction?:string}) {
  const [provider,setProvider] = useState<Provider|undefined>(bridges.find(name => name===initialAction));
  const [failure,setFailure] = useState("");
  return <div className="view">
    <Section title="Local Weather" className="glass padded-section">
      <p className="hint">Home and Chat use the saved weather snapshot. Last updated {state.weather.observed}.</p>
      <form className="form inline-form" onSubmit={async event => {
        event.preventDefault();const fields = new FormData(event.currentTarget);
        await save({type:"weather",degrees:Number(fields.get("degrees")),condition:String(fields.get("condition")) as typeof weatherConditions[number]});
      }}>
        <label>Degrees (°F)<input name="degrees" type="number" min="-100" max="150" defaultValue={state.weather.degrees} required/></label>
        <label>Conditions<select name="condition" defaultValue={state.weather.condition}>{weatherConditions.map(condition => <option key={condition}>{condition}</option>)}</select></label>
        <Button icon="check" className="tint" type="submit">Save Weather</Button>
      </form>
    </Section>
    <Section title="Connected Apps" className="glass padded-section">
      <p className="hint">Import a normalized JSON export from disk. Open each bridge to see its format.</p>
      <div className="inner-list">{state.bridges.map(bridge => <div className="list-row" key={bridge.name}>
        <Emblem icon={bridge.name==="Cash App" ? "dollar" : "radio"}/><div className="row-copy"><strong>{bridge.name}</strong><small>{bridge.records ? `${bridge.records} records · ${bridge.imported}` : "Ready for import"}</small></div>
        <Button icon="plus" className="compact" onClick={() => {setFailure("");setProvider(bridge.name as Provider);}}>Import <span className="sr-only">{bridge.name}</span></Button>
      </div>)}</div>
    </Section>
    <Section title="Planner & HUD Relay" className="glass padded-section">
      <div className="definition-list"><div><strong>Active planner</strong><span>{state.planner}</span></div>
        <div><strong>Local HUD feed</strong><code>/api/hud?stream=1</code></div>
        <div><strong>Relay credential</strong><code>.runtime/hud-token</code></div></div>
    </Section>
    {provider && <Modal title={`Import ${provider}`} onClose={() => setProvider(undefined)}>
      <form className="form" onSubmit={async event => {
        event.preventDefault();const file = new FormData(event.currentTarget).get("export");
        try {
          if (!(file instanceof File) || !file.size || file.size>128000) throw new Error();
          const data:unknown = JSON.parse(await file.text());
          if (await save({type:"import",provider,data})) setProvider(undefined);
        } catch {
          setFailure("Choose a valid JSON file under 128 KB.");
        }
      }}>
        <label>Local JSON export<input name="export" type="file" accept=".json,application/json" required/></label>
        {failure && <p className="hint" role="alert">{failure}</p>}
        <details><summary>Show example format</summary><pre>{JSON.stringify(importExamples[provider] ?? importExamples.activity,null,2)}</pre></details>
        <Button icon="plus" className="tint" type="submit">Import Records</Button>
      </form>
    </Modal>}
  </div>;
}
