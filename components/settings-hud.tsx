"use client";

import { useState } from "react";
import { bridges,weatherConditions,type State } from "../lib/domain";
import type { Save } from "./home-chat";
import { Button,Emblem,Modal,Section } from "./ui";
import { connect } from "./connectors";

const importExamples: Record<string,unknown> = {
  Quizlet:{memories:["Review the vocabulary cards in the evening."]},
  "Cash App":{transactions:[{title:"Cash App purchase",day:"2026-06-24",category:"Wants",cents:450,kind:"expense"}]},
  activity:{workouts:[{title:"Activity export",kind:"Imported",day:"2026-06-24",time:"18:30",minutes:30,steps:1800,calories:150,miles:1}]},
};
type Provider = typeof bridges[number];

export function Settings({state,save,onState,initialAction}:{state:State;save:Save;onState:(state:State)=>void;initialAction?:string}) {
  const [provider,setProvider] = useState<Provider|undefined>(bridges.find(name => name===initialAction));
  const [failure,setFailure] = useState("");
  const [weatherStatus,setWeatherStatus]=useState("");
  const [working,setWorking]=useState(false);
  const [confirmCloud,setConfirmCloud]=useState(false);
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
      <form className="form" onSubmit={async event=>{
        event.preventDefault();
        const city=String(new FormData(event.currentTarget).get("city")).trim();
        setWorking(true);setWeatherStatus("");
        try {
          const result=await connect("weather",city);onState(result.state);
          setWeatherStatus(city ? `Live weather enabled for ${city}. Observed ${result.state.weather.observed}.` : "Live weather disabled. The saved snapshot remains available.");
        } catch (error) {setWeatherStatus(error instanceof Error ? error.message : "Weather settings could not be saved.");}
        finally {setWorking(false);}
      }}>
        <label>Open-Meteo city or region<input name="city" maxLength={100} placeholder="City or region" defaultValue={state.weatherCity}/></label>
        <p className="hint">Save a city to enable live weather. Clear it to use the local snapshot. Only the location is sent to Open-Meteo.</p>
        <Button icon="sun" className="tint" type="submit" disabled={working}>{working?"Checking Weather…":"Save Live Weather Settings"}</Button>
        {weatherStatus && <p className="hint" role="status">{weatherStatus}</p>}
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
      <form className="form" onSubmit={event=>{
        event.preventDefault();
        const provider=String(new FormData(event.currentTarget).get("provider")) as "auto"|"offline"|"ollama"|"openrouter";
        if (provider==="openrouter" && state.agentProvider!=="openrouter") setConfirmCloud(true);
        else void save({type:"agentProvider",provider});
      }}>
        <label>Chat provider<select name="provider" key={state.agentProvider} defaultValue={state.agentProvider}>
          <option value="auto">Automatic · local Ollama when configured</option><option value="offline">Deterministic offline</option>
          <option value="ollama">Local Ollama</option><option value="openrouter">OpenRouter · send conversation and tool results</option>
        </select></label>
        <Button icon="check" type="submit">Save Chat Provider</Button>
      </form>
      <div className="definition-list"><div><strong>Local model</strong><span>{state.planner}</span></div>
        <div><strong>Active chat setting</strong><span>{state.agentProvider}</span></div>
        <div><strong>Local HUD feed</strong><code>/api/hud?stream=1</code></div>
        <div><strong>Relay credential</strong><code>.runtime/hud-token</code></div></div>
    </Section>
    {confirmCloud && <Modal title="Enable OpenRouter?" onClose={()=>setConfirmCloud(false)}>
      <div className="form"><p>Your current request, up to six recent messages, and relevant tool results can be sent to the configured OpenRouter model. Proposed writes still require approval in Jarvis.</p>
        <div className="control-group">
          <Button className="tint" onClick={async()=>{if(await save({type:"agentProvider",provider:"openrouter"})) setConfirmCloud(false);}}>Enable OpenRouter</Button>
          <Button onClick={()=>setConfirmCloud(false)}>Keep Current Provider</Button>
        </div>
      </div>
    </Modal>}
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
