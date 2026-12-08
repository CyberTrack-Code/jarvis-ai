"use client";

import { useEffect,useState } from "react";
import type { State } from "../lib/domain";
import { Button,Emblem,Modal } from "./ui";

export type SystemStatus={cpu:number;ram:number;battery:number|null;power:string;audio:string};
type ConnectorResponse={state:State;imported?:number};

export async function connect(kind:"bank"|"calendar"|"weather",content:string):Promise<ConnectorResponse> {
  const response=await fetch("/api/connectors",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind,content})});
  const payload=await response.json();
  if (!response.ok) throw new Error(payload.error ?? "The connector is unavailable.");
  return payload;
}

export function FileImport({kind,onState,onClose}:{kind:"bank"|"calendar";onState:(state:State)=>void;onClose:()=>void}) {
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  return <Modal title={kind==="bank" ? "Import Bank Statement" : "Import Calendar"} onClose={onClose}>
    <form className="form" onSubmit={async event=>{
      event.preventDefault();
      const file=new FormData(event.currentTarget).get("file");
      if (!(file instanceof File) || !file.size || file.size>250000) {setError(true);setStatus("Choose a file up to 250 KB.");return;}
      setBusy(true);setError(false);setStatus("");
      try {
        const result=await connect(kind,await file.text());
        onState(result.state);
        setStatus(`Processed ${result.imported ?? 0} ${kind==="bank"?"transactions":"events"}.`);
      } catch (error) {
        setError(true);setStatus(error instanceof Error ? error.message : "Import failed.");
      } finally {setBusy(false);}
    }}>
      <label>{kind==="bank" ? "CSV statement file" : "iCalendar file"}<input name="file" type="file" required accept={kind==="bank"?".csv,text/csv":".ics,text/calendar"}/></label>
      <p className="hint">{kind==="bank" ? "Use Date, Description and Amount, or separate Debit and Credit columns. Negative amounts are expenses. Unclassified expenses go to Needs." :
        "Events are added to Today. Identical titles and start times are skipped."}</p>
      <Button icon="plus" className="tint" type="submit" disabled={busy}>{busy ? "Importing…" : "Import File"}</Button>
      {status && <p className={error?"form-error":"hint"} role={error?"alert":"status"}>{status}</p>}
    </form>
  </Modal>;
}

export function SystemCard() {
  const [system,setSystem]=useState<SystemStatus>();
  useEffect(()=>{
    const abort=new AbortController();
    const read=async ()=>{
      try {
        const response=await fetch("/api/connectors?kind=system",{signal:abort.signal,cache:"no-store"});
        if (response.ok) setSystem(await response.json());
      } catch { /* Preserve the last sampled status. */ }
    };
    void read();
    const interval=setInterval(()=>void read(),4000);
    return ()=>{abort.abort();clearInterval(interval);};
  },[]);
  return <section className="glass padded-section section" aria-label="Windows system telemetry">
    <div className="section-head"><h2>Windows System</h2><Emblem icon="activity"/></div>
    {system ? <div className="system-stats">
      <div><strong>{system.cpu}%</strong><span>CPU</span></div>
      <div><strong>{system.ram}%</strong><span>Memory</span></div>
      <div><strong>{system.battery===null ? system.power : `${system.battery}%`}</strong><span>Battery</span></div>
      <div><strong>{system.audio}</strong><span>Audio device</span></div>
    </div> : <p className="hint">Sampling Windows telemetry…</p>}
  </section>;
}
