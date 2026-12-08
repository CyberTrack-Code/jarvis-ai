import { z } from "zod";
import { dayLabel,timeLabel } from "../dates.ts";
import { categories,type State } from "../domain.ts";
import { recall } from "../memory/semantic.ts";
import { InputError,type Store } from "../store.ts";
import { mutation,text,type Mutation } from "../validation.ts";

const day = z.iso.date().refine(value => value>="1900-01-01" && value<="2199-12-31");
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const name = text(100);
const int = (min:number,max:number) => z.number().int().min(min).max(max);
const money = (cents:number) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(cents/100);
const q = (str:string) => `“${str}”`;
const normalized = (str:string) => str.normalize("NFKC").trim().toLocaleLowerCase("en-US");
function one<T>(rows:T[],needle:string,label:(row:T)=>string) {
  const key = normalized(needle);
  const same = rows.filter(row => normalized(label(row))===key);
  const matches = same.length ? same : rows.filter(row => normalized(label(row)).includes(key));
  if (matches.length!==1) throw new InputError(matches.length ? `More than one item matches ${q(needle)}.` : `I couldn’t find ${q(needle)}.`);
  return matches[0];
}

type Outcome = { receipt:string; output?:string; change?:Mutation };
function define<T extends z.ZodType>(description:string,parameters:T,invoke:(args:z.infer<T>,state:State)=>Outcome) {
  const schema = z.toJSONSchema(parameters);
  delete schema.$schema;
  return {
    description,schema,
    run(args:unknown,state:State) {
      const parsed = parameters.safeParse(args);
      if (!parsed.success) throw new InputError("The tool needs valid and complete values.");
      const result = invoke(parsed.data,state);
      if (result.change) {
        const checked = mutation.safeParse(result.change);
        if (!checked.success) throw new InputError("These values are outside the workstation’s supported range.");
        return {...result,change:checked.data};
      }
      return result;
    },
  };
}

export const tools = {
  create_schedule_event:define("Add a named calendar block on an ISO date at a 24-hour local time.",
    z.strictObject({title:name,day,time}),(args,state) => {
      if (state.events.some(item => item.day===args.day && item.time===args.time && normalized(item.title)===normalized(args.title))) {
        return {receipt:`${q(args.title)} is already scheduled`};
      }
      return {receipt:`Added ${q(args.title)} to ${args.day===state.today ? "Today" : dayLabel(args.day,{month:"short",day:"numeric"})} at ${timeLabel(args.time)}`,
        change:{type:"addEvent",...args}};
    }),
  list_schedule_events:define("Read calendar events on an ISO date.",z.strictObject({day}),(args,state) => {
    const rows = state.events.filter(row => row.day===args.day).slice(0,20);
    return {receipt:`Read ${rows.length} schedule blocks`,output:rows.length ? rows.map(item => `- ${timeLabel(item.time)} · ${item.title}${item.done ? " (complete)" : ""}`).join("\n") : "Your calendar is clear for that date."};
  }),
  complete_task:define("Complete or reopen a calendar task by title and ISO date.",
    z.strictObject({title:name,day,done:z.boolean()}),(args,state) => {
      const row = one(state.events.filter(item => item.day===args.day),args.title,item => item.title);
      return {receipt:`${args.done ? "Completed" : "Reopened"} ${q(row.title)}`,change:{type:"completeEvent",id:row.id,value:args.done}};
    }),
  save_memory:define("Save a user-requested private memory.",
    z.strictObject({text:text(360)}),(args,state) => state.memories.some(item => normalized(item.text)===normalized(args.text))
      ? {receipt:"That memory is already saved",output:`I already remember: ${args.text}`}
      : {receipt:"Saved a private memory",output:`I’ll remember: ${args.text}`,change:{type:"saveMemory",text:args.text}}),
  search_memories:define("Search active private memories by topic.",
    z.strictObject({query:z.union([text(250),z.literal("")])}),(args,state) => {
      const found = recall(state.memories,args.query);
      return {receipt:`Found ${found.length} memories`,output:found.length ? found.map(item => `• ${item.text}`).join("\n") : "I couldn’t find a matching memory."};
    }),
  log_workout:define("Log a workout and the measurements the user supplied. Use zero for unreported measurements.",
    z.strictObject({title:name,day,time,kind:z.enum(["Run","Strength","Yoga","Walk","Other"]),minutes:int(1,1440),
      steps:int(0,100000),calories:int(0,10000),miles:z.number().min(0).max(200)}),(args) =>
      ({receipt:`Logged ${q(args.title)} · ${args.minutes} min`,change:{type:"workout",workout:args}})),
  get_fitness_summary:define("Read today’s activity totals.",z.strictObject({}),(_args,state) => {
    const m = state.metrics;
    return {receipt:"Read today’s fitness totals",output:`**Today’s activity**\n\n- Steps: ${m.steps.toLocaleString("en-US")} / 10,000\n- Calories: ${m.calories}\n- Active time: ${m.minutes} min\n- Distance: ${Number(m.miles.toFixed(2))} mi`};
  }),
  log_transaction:define("Record a local ledger entry. Amount is a positive integer in cents.",
    z.strictObject({title:name,day,cents:int(1,1000000000),category:z.enum([...categories,"Income"]),
      kind:z.enum(["income","expense","deposit","transfer"])}),(args) =>
      ({receipt:`Logged ${money(args.cents)} ${args.title} under ${args.category}`,change:{type:"transaction",transaction:args}})),
  get_money_summary:define("Read current balance, monthly spend and budget.",z.strictObject({}),(_args,state) =>
    ({receipt:"Read current budget and cashflow",output:`**Money overview**\n\n- Balance: ${money(state.balance)}\n- Monthly spending: ${money(state.briefing.spend)}\n- Monthly budget: ${money(state.budget)}`})),
  update_project_progress:define("Set progress on a named project. Use the Projects read tool to find exact titles.",
    z.strictObject({title:name,progress:int(0,100)}),(args,state) => {
      const row = one(state.projects,args.title,item => item.title);
      return {receipt:`Updated ${row.title} to ${args.progress}%`,change:{type:"progress",kind:"projects",id:row.id,value:args.progress}};
    }),
  update_goal_milestone:define("Set a named milestone’s completed count, within its target.",
    z.strictObject({title:name,current:int(0,1000)}),(args,state) => {
      const row = one(state.milestones,args.title,item => item.title);
      if (args.current>row.target) throw new InputError(`This milestone’s target is ${row.target}.`);
      return {receipt:`Updated ${row.title} to ${args.current}/${row.target}`,change:{type:"milestone",id:row.id,value:args.current}};
    }),
  control_smart_home_device:define("Change a modeled device. Thermostat is 50–90 °F. Others accept 0/1 for off/on, disarmed/armed, unlocked/locked, open/closed, paused/playing.",
    z.strictObject({id:z.enum(["lights","thermostat","security","music","door","garage"]),value:int(0,1000)}),(args,state) => {
      if (args.id==="thermostat" && (args.value<50 || args.value>90)) throw new InputError("The thermostat accepts 50–90°F.");
      if (args.id!=="thermostat" && args.value>1) throw new InputError("Choose one of the device’s two supported states.");
      const row = state.devices.find(item => item.id===args.id)!;
      const options:Record<string,[string,string]> = {lights:["off","on"],security:["disarmed","armed"],music:["paused","playing"],door:["unlocked","locked"],garage:["open","closed"]};
      const value = args.id==="thermostat" ? `${args.value}°F` : options[args.id][args.value];
      return {receipt:`Set ${row.name} to ${value}`,change:{type:"device",...args}};
    }),
  log_relationship_interaction:define("Record a local note, message draft or video-call record for a contact.",
    z.strictObject({contact:name,kind:z.enum(["Note","Message draft","Video call"]),text:text(360)}),(args,state) => {
      const row = one(state.contacts,args.contact,item => item.name);
      return {receipt:`Saved ${args.kind.toLowerCase()} for ${row.name}`,change:{type:"interaction",id:row.id,kind:args.kind,text:args.text}};
    }),
  push_hud_card:define("Publish a short glanceable card to the companion and authenticated relay.",
    z.strictObject({detail:text(110),urgent:z.boolean()}),(args) =>
      ({receipt:`Sent ${q(args.detail)} to the HUD`,change:{type:"pushHud",...args}})),
  read_workspace:define("Read projects, goals with milestones, contacts, modeled home devices, weather, notifications, HUD cards, or connector settings.",
    z.strictObject({view:z.enum(["projects","goals","contacts","devices","weather","notifications","hud","connectors"])}),(args,state) => {
      const views = {
        projects:state.projects.map(item => `${item.title} · ${item.progress}%`),
        goals:[...state.goals.map(item => `${item.title} · ${item.progress}%`),...state.milestones.map(item => `${item.title} · ${item.current}/${item.target}`)],
        contacts:state.contacts.map(item => `${item.name} · ${item.category} · ${item.status}`),
        devices:state.devices.map(item => `${item.name} · ${item.id==="thermostat" ? `${item.value}°F` : item.value ? "Enabled" : "Disabled"}`),
        weather:[`${state.weather.degrees}°F · ${state.weather.condition} · ${state.weather.observed}`],
        notifications:state.notifications.map(item => `${item.category} · ${item.text}`),
        hud:state.hud.cards.map(item=>`${item.label} · ${item.detail}`),
        connectors:[`Chat preference · ${state.agentProvider}`,`Live weather · ${state.weatherCity || "disabled"}`,...state.bridges.map(item => `${item.name} · ${item.records} imported`)],
      };
      return {receipt:`Read ${args.view}`,output:views[args.view].slice(0,20).map(value=>`- ${value}`).join("\n") || "There are no matching records."};
    }),
  update_workspace:define("Set progress on a goal, mark one notification read, set the monthly budget in cents, or save a local weather snapshot.",
    z.discriminatedUnion("view",[
      z.strictObject({view:z.literal("goal"),title:name,progress:int(0,100)}),
      z.strictObject({view:z.literal("notification"),title:name}),
      z.strictObject({view:z.literal("budget"),cents:int(1,1000000000)}),
      z.strictObject({view:z.literal("weather"),degrees:int(-100,150),condition:z.enum(["Sunny","Partly cloudy","Cloudy","Rain","Snow"])}),
    ]),(args,state) => {
      if (args.view==="goal") {
        const row = one(state.goals,args.title,item => item.title);
        return {receipt:`Set ${row.title} to ${args.progress}%`,change:{type:"progress",kind:"goals",id:row.id,value:args.progress}};
      }
      if (args.view==="notification") {
        const row = one(state.notifications,args.title,item => item.text);
        return {receipt:`Marked ${row.category} notification as read`,change:{type:"notification",id:row.id,decision:"read"}};
      }
      if (args.view==="weather") return {receipt:`Saved local weather · ${args.degrees}°F · ${args.condition}`,
        change:{type:"weather",degrees:args.degrees,condition:args.condition}};
      return {receipt:`Set the monthly budget to ${money(args.cents)}`,change:{type:"budget",cents:args.cents}};
    }),
};
export type ToolName = keyof typeof tools;
export type Call = {name:ToolName;args:unknown};
export const declarations = Object.entries(tools).map(([name,{description,schema}]) => ({
  type:"function",function:{name,description,parameters:schema},
}));
export function isTool(name:string):name is ToolName { return Object.hasOwn(tools,name); }

export function runTool(db:Store,run:string,ordinal:number,call:Call,approval:boolean) {
  const handler = tools[call.name];
  try {
    const result = handler.run(call.args,db.state());
    const pending = approval && !!result.change;
    const receipt = db.recordTool(run,ordinal,call.name,call.args,result.receipt,pending ? "proposed" : "done",pending ? undefined : result.change);
    return {receipt,output:pending ? `Approval required in Jarvis: ${result.receipt}. No change was applied.` : result.output ?? result.receipt};
  } catch (error) {
    const message = error instanceof InputError ? error.message : "The operation could not be saved.";
    return {receipt:db.recordTool(run,ordinal,call.name,{},message,"failed"),output:message};
  }
}

export function resolveTool(db:Store,id:number,approve:boolean) {
  const proposal = db.toolProposal(id);
  if (!proposal || !isTool(proposal.name)) throw new InputError("This proposal is no longer available.");
  if (proposal.expires<=db.now().getTime()) throw new InputError("The proposal expired without applying a change.");
  if (proposal.running) throw new InputError("Wait until the reply finishes before deciding this proposal.");
  if (!approve) return db.decideTool(id,false,"Declined");
  const outcome = tools[proposal.name].run(JSON.parse(proposal.args),db.state());
  db.decideTool(id,true,outcome.receipt,outcome.change);
}
