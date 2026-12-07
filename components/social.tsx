"use client";

import { useState } from "react";
import { contactGroups,statuses,type Contact,type State } from "../lib/domain";
import type { Save } from "./home-chat";
import type { Navigate } from "./navigation";
import { Button,Emblem,Empty,Filters,Icon,IconButton,Modal,Section,Tile } from "./ui";

type ContactAction = "Add Contact"|"Message draft"|"Video call"|"Plan Event"|"Note";
type Group = typeof contactGroups[number];
const actionNames = {"Add Contact":"Add Contact","Message draft":"Send Message","Video call":"Video Call","Plan Event":"Plan Event",Note:"Add Interaction Note"};

export function Relationships({state,save,navigate,initialAction,initialItem}:{state:State;save:Save;navigate:Navigate;initialAction?:string;initialItem?:number}) {
  const initial = state.contacts.find(contact => contact.id===initialItem);
  const [group,setGroup] = useState<Group>(initial ? initial.category as Group : "Friends");
  const [action,setAction] = useState<ContactAction|undefined>(initialAction && Object.hasOwn(actionNames,initialAction) ? initialAction as ContactAction : undefined);
  const [activeId,setActiveId] = useState(initial?.id);
  const [actionContact,setActionContact] = useState<number>();
  const active = state.contacts.find(contact => contact.id===activeId);
  const rows = state.contacts.filter(contact => contact.category===group);

  function choose(next:ContactAction,id?:number) {
    setActionContact(id);setAction(next);
  }

  return <div className="view">
    <Filters options={contactGroups} value={group} onSelect={setGroup} label="Relationship category"/>
    <Section title="Recent">
      <div className="glass list">{rows.length ? rows.map(contact => <button key={contact.id} className="list-row row-button" type="button" onClick={() => setActiveId(contact.id)}>
        <Emblem icon="user"/><div className="row-copy"><strong>{contact.name}</strong>
          <small className="status-copy"><i className={contact.status==="Offline"?"offline":""}/>{contact.status} · {contact.recent}</small>
        </div><Icon name="right" size={19}/>
      </button>) : <Empty>No contacts in {group.toLowerCase()}.</Empty>}</div>
    </Section>
    <Section title="Quick Actions">
      <div className="quick-grid four">
        <Tile icon="chat" label="Send Message" onClick={() => choose("Message draft")}/>
        <Tile icon="video" label="Video Call" onClick={() => choose("Video call")}/>
        <Tile icon="addUser" label="Add Contact" onClick={() => choose("Add Contact")}/>
        <Tile icon="calendar" label="Plan Event" onClick={() => choose("Plan Event")}/>
      </div>
    </Section>
    {active && !action && <Modal title={active.name} onClose={() => setActiveId(undefined)}>
      <div className="form">
        {active.note && <p className="hint">{active.note}</p>}
        <label>Contact status<select value={active.status} onChange={event => void save({type:"contactStatus",id:active.id,status:event.target.value as Contact["status"] as typeof statuses[number]})}>
          {statuses.map(status => <option key={status}>{status}</option>)}
        </select></label>
        <div className="wrap-controls">
          <Button icon="chat" onClick={() => choose("Message draft",active.id)}>Send Message</Button>
          <Button icon="video" onClick={() => choose("Video call",active.id)}>Video Call</Button>
          <Button icon="calendar" onClick={() => choose("Plan Event",active.id)}>Plan Event</Button>
          <Button icon="plus" onClick={() => choose("Note",active.id)}>Add Note</Button>
        </div>
        <h3>Interaction Memory</h3>
        {state.interactions.some(row => row.contactId===active.id) ? <ul className="plain-list">{state.interactions.filter(row => row.contactId===active.id)
          .map(row => <li key={row.id}><strong>{row.kind} · {row.day}</strong><small>{row.text}</small></li>)}</ul> : <p className="hint">No interactions recorded.</p>}
      </div>
    </Modal>}
    {action && <Modal title={actionNames[action]} onClose={() => setAction(undefined)}>
      {action!=="Add Contact" && !state.contacts.length ? <Empty>Add a contact to get started.</Empty> :
        <form className="form" onSubmit={async event => {
          event.preventDefault();const fields = new FormData(event.currentTarget);
          const id = Number(fields.get("id"));
          let success:boolean;
          if (action==="Add Contact") {
            const category = String(fields.get("category")) as Group;
            success = await save({type:"contact",name:String(fields.get("name")),category,
              status:String(fields.get("status")) as typeof statuses[number],note:String(fields.get("note"))});
            if (success) setGroup(category);
          } else if (action==="Plan Event") {
            const day = String(fields.get("day"));
            success = await save({type:"addEvent",day,time:String(fields.get("time")),title:String(fields.get("title"))});
            if (success) navigate("today",{day});
          } else {
            success = await save({type:"interaction",id,kind:action,text:String(fields.get("text"))});
          }
          if (success) setAction(undefined);
        }}>
          {action==="Add Contact" ? <>
            <label>Name<input name="name" maxLength={80} required/></label>
            <div className="field-grid">
              <label>Category<select name="category" defaultValue={group}>{contactGroups.map(category => <option key={category}>{category}</option>)}</select></label>
              <label>Status<select name="status" defaultValue="Offline">{statuses.map(status => <option key={status}>{status}</option>)}</select></label>
            </div>
            <label>Notes<textarea name="note" maxLength={360} rows={3}/></label>
          </> : <>
            <label>Contact<select name="id" defaultValue={actionContact}>{state.contacts.map(contact => <option key={contact.id} value={contact.id}>{contact.name}</option>)}</select></label>
            {action==="Plan Event" ? <>
              <label>Event title<input name="title" maxLength={100} required defaultValue={actionContact ? `Catch up with ${active?.name ?? ""}` : undefined}/></label>
              <div className="field-grid"><label>Date<input name="day" type="date" defaultValue={state.today} required/></label>
                <label>Time<input name="time" type="time" defaultValue="18:00" required/></label></div>
            </> : <>
              <label>{action==="Message draft" ? "Message draft" : "Interaction notes"}<textarea name="text" rows={4} maxLength={360} required defaultValue={action==="Video call" ? "Plan a video call." : undefined}/></label>
              <p className="hint">{action==="Message draft" ? "Save as a local draft." : "Record this interaction in Jarvis."}</p>
            </>}
          </>}
          <Button icon="check" type="submit" className="tint">{action==="Message draft" ? "Save Draft" : "Save"}</Button>
        </form>}
    </Modal>}
  </div>;
}

const noticeIcons:Record<string,string> = {Calendar:"calendar",Messages:"chat",Project:"code",Fitness:"activity",Money:"dollar",System:"shield"};
const noticeViews:Record<string,Parameters<Navigate>[0]> = {Calendar:"today",Messages:"relationships",Project:"projects",Fitness:"fitness",Money:"money",System:"smart-home"};

export function Notifications({state,save,navigate}:{state:State;save:Save;navigate:Navigate}) {
  const [filter,setFilter] = useState<"All"|"Unread"|"Important">("All");
  const [selection,setSelection] = useState<number>();
  const [clear,setClear] = useState(false);
  const unread = state.notifications.filter(item => !item.read).length;
  const items = state.notifications.filter(item => filter==="All" || (filter==="Unread" ? !item.read : item.important));
  const selected = state.notifications.find(item => item.id===selection);
  return <div className="view">
    <Filters options={["All","Unread","Important"] as const} value={filter} onSelect={setFilter} labels={{Unread:`Unread (${unread})`}} label="Filter notifications"/>
    <div className="card-stack">{items.length ? items.map(item => <div className="glass notice" key={item.id}>
      <button type="button" className="notice-main" onClick={() => {
        setSelection(item.id);
        if (!item.read) void save({type:"notification",id:item.id,decision:"read"});
      }}>
        <Emblem icon={noticeIcons[item.category]}/><span className="row-copy"><strong>{item.category}{!item.read && <i className="unread-dot" aria-label="Unread"/>}</strong><small>{item.text}</small></span>
        <time>{item.recent}</time>
      </button>
      <IconButton icon="close" label={`Dismiss ${item.category} notification`} onClick={() => void save({type:"notification",id:item.id,decision:"dismiss"})}/>
    </div>) : <div className="glass"><Empty>You’re all caught up.</Empty></div>}</div>
    <div className="center"><Button icon="trash" className="tint" onClick={() => setClear(true)} disabled={!state.notifications.length}>Clear All</Button></div>
    {clear && <Modal title="Clear All Notifications" onClose={() => setClear(false)}>
      <div className="form"><p>Dismiss all {state.notifications.length} notifications from your inbox?</p>
        <Button icon="trash" className="tint" onClick={async () => { if (await save({type:"clearNotifications"})) setClear(false); }}>Clear All</Button>
      </div>
    </Modal>}
    {selected && <Modal title={selected.category} onClose={() => setSelection(undefined)}>
      <div className="form"><p>{selected.text}</p>
        <Button icon="bell" onClick={() => void save({type:"notification",id:selected.id,decision:"importance"})}>{selected.important ? "Remove Important Flag" : "Mark Important"}</Button>
        <Button icon="arrow" className="tint" onClick={() => navigate(noticeViews[selected.category])}>Open {selected.category}</Button>
      </div>
    </Modal>}
  </div>;
}
