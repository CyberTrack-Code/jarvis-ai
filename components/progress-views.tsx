"use client";

import { useEffect,useState } from "react";
import { dayLabel } from "../lib/dates";
import type { ProgressItem,State } from "../lib/domain";
import type { Save } from "./home-chat";
import type { Navigate } from "./navigation";
import { Button,Emblem,Empty,Filters,Icon,IconButton,Modal,Progress,Section,Tile } from "./ui";

type AssetData = { timeline:{id:number;day:string;progress:number}[]; files:{id:number;name:string;size:number}[] };

export function ProgressView({kind,state,save,navigate,initialItem}:{kind:"projects"|"goals";state:State;save:Save;navigate:Navigate;initialItem?:number}) {
  const project = kind==="projects";
  const itemName = project ? "Project" : "Goal";
  const initial = state[kind].find(item => item.id === initialItem);
  const [tab,setTab] = useState<"Active"|"Completed">(initial?.progress === 100 ? "Completed" : "Active");
  const [selected,setSelected] = useState<number | undefined>(initial?.id);
  const [creating,setCreating] = useState(false);
  const [assetMode,setAssetMode] = useState<"Timeline"|"Files">();
  const [assetId,setAssetId] = useState(state.projects[0]?.id);
  const [assetData,setAssetData] = useState<AssetData>();
  const [assetError,setAssetError] = useState("");
  const [assetRevision,refreshAssets] = useState(0);
  const item = state[kind].find(entry => entry.id === selected);
  const rows = state[kind].filter(entry => (entry.progress===100) === (tab==="Completed"));

  useEffect(() => {
    if (!assetMode || !assetId) return;
    const abort = new AbortController();
    fetch(`/api/workstation?project=${assetId}`,{signal:abort.signal})
      .then(response => { if (!response.ok) throw new Error();return response.json(); })
      .then(data => { setAssetData(data);setAssetError(""); })
      .catch(() => { if (!abort.signal.aborted) {setAssetData(undefined);setAssetError("Project details are unavailable.");} });
    return () => abort.abort();
  },[assetMode,assetId,assetRevision]);

  function openAssets(mode:"Timeline"|"Files") {
    setAssetData(undefined);
    setAssetError("");
    setAssetMode(mode);
  }

  return <div className="view">
    <Filters options={["Active","Completed"] as const} value={tab} onSelect={setTab} label={`Filter ${kind}`}/>
    <div className="card-stack">{rows.length ? rows.map(entry => <button type="button" key={entry.id} className="glass progress-card" onClick={() => setSelected(entry.id)}>
      <Emblem icon={entry.icon}/>
      <div className="progress-body">
        <strong>{entry.title}</strong>
        {project ? <div className="status-line"><span className="tag"><i/>{entry.progress===100 ? "Completed" : entry.progress>=35 ? "In Progress" : "Planning"}</span><b>{entry.progress}%</b></div> : <b>{entry.progress}%</b>}
        <Progress value={entry.progress} label={`${entry.title} progress`}/>
      </div>
      <Icon name="right" size={19}/>
    </button>) : <div className="glass"><Empty>No {tab.toLowerCase()} {kind}.</Empty></div>}</div>
    {project ? <Section title="Quick Actions">
      <div className="quick-grid four">
        <Tile icon="plus" label="New Project" onClick={() => setCreating(true)}/>
        <Tile icon="bell" label="Notifications" onClick={() => navigate("notifications")}/>
        <Tile icon="timeline" label="Timeline" onClick={() => openAssets("Timeline")}/>
        <Tile icon="file" label="Files" onClick={() => openAssets("Files")}/>
      </div>
    </Section> : <>
      <div className="center"><Button icon="plus" className="tint" onClick={() => setCreating(true)}>Add Goal</Button></div>
      <Section title="Milestones">
        <div className="glass list">{state.milestones.map(step => <div className="list-row milestone-row" key={step.id}>
          <Emblem icon={step.icon}/><div className="row-copy"><strong>{step.title}</strong><small>{state.goals.find(goal => goal.id === step.goalId)?.title}</small></div>
          <strong>{step.current}/{step.target}</strong>
          <div className="control-group">
            {step.target>1 && <IconButton icon="minus" label={`Decrease ${step.title}`} disabled={step.current===0} onClick={() => void save({type:"milestone",id:step.id,value:step.current-1})}/>}
            <IconButton icon={step.target===1 ? "check" : "plus"} label={step.target===1 ? `Toggle ${step.title}` : `Increase ${step.title}`}
              disabled={step.target>1 && step.current===step.target} aria-pressed={step.target===1 ? step.current===1 : undefined}
              onClick={() => void save({type:"milestone",id:step.id,value:step.target===1 ? 1-step.current : step.current+1})}/>
          </div>
        </div>)}</div>
      </Section>
    </>}
    {creating && <Modal title={project ? "New Project" : "Add Goal"} onClose={() => setCreating(false)}>
      <ProgressForm itemName={itemName} onSave={async (title,progress,note) => {
        if (await save({type:"newProgress",kind,title,progress,note})) {
          setTab(progress===100 ? "Completed" : "Active");setCreating(false);
        }
      }}/>
    </Modal>}
    {item && <Modal title={item.title} onClose={() => setSelected(undefined)}>
      <ProgressForm key={item.id} itemName={itemName} item={item} onSave={async (_title,value) => {
        if (await save({type:"progress",kind,id:item.id,value})) {
          setTab(value===100 ? "Completed" : "Active");setSelected(undefined);
        }
      }}/>
    </Modal>}
    {assetMode && <Modal title={`Project ${assetMode}`} onClose={() => setAssetMode(undefined)}>
      {!state.projects.length ? <Empty>Add a project first.</Empty> : <div className="form">
        <label>Project<select value={assetId} onChange={event => {setAssetData(undefined);setAssetId(Number(event.target.value));}}>
          {state.projects.map(entry => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
        </select></label>
        {assetError && <p role="alert">{assetError}</p>}
        {assetMode === "Timeline" && assetData && <ul className="plain-list">{assetData.timeline.map(entry => <li key={entry.id}>{dayLabel(entry.day,{month:"short",day:"numeric",year:"numeric"})} · {entry.progress}%</li>)}</ul>}
        {assetMode === "Files" && <>
          {assetData?.files.length ? <ul className="plain-list">{assetData.files.map(file => <li key={file.id}><a href={`/api/workstation?file=${file.id}`} download={file.name}>{file.name}</a> · {file.size} B</li>)}</ul> : <p className="hint">No files attached.</p>}
          <form className="form" onSubmit={async event => {
            event.preventDefault();const form = event.currentTarget;
            const file = new FormData(form).get("file");
            if (!(file instanceof File) || !file.size || file.size>256000) {setAssetError("Choose a nonempty file up to 256 KB.");return;}
            const base64 = btoa(Array.from(new Uint8Array(await file.arrayBuffer()),byte => String.fromCharCode(byte)).join(""));
            if (await save({type:"projectFile",id:assetId,name:file.name,mime:file.type || "application/octet-stream",base64})) {
              form.reset();refreshAssets(value => value+1);
            }
          }}><label>Attach a local file<input name="file" type="file" required/></label>
            <Button icon="paperclip" className="tint" type="submit">Attach File</Button>
          </form>
        </>}
      </div>}
    </Modal>}
  </div>;
}

function ProgressForm({itemName,item,onSave}:{itemName:string;item?:ProgressItem;onSave:(title:string,value:number,note:string)=>Promise<void>}) {
  const [value,setValue] = useState(item?.progress ?? 0);
  return <form className="form" onSubmit={event => {
    event.preventDefault();const fields = new FormData(event.currentTarget);
    void onSave(item?.title ?? String(fields.get("title")),value,item?.note ?? String(fields.get("note")));
  }}>
    {item ? item.note && <p className="hint">{item.note}</p> : <>
      <label>{itemName} name<input name="title" required maxLength={100}/></label>
      <label>Notes<textarea name="note" maxLength={360} rows={3}/></label>
    </>}
    <label className="range-label">Progress <output>{value}%</output>
      <input aria-label={`${itemName} progress`} type="range" min="0" max="100" value={value} onChange={event => setValue(Number(event.target.value))}/>
    </label>
    <Button icon="check" className="tint" type="submit">Save {item ? "Progress" : itemName}</Button>
  </form>;
}
