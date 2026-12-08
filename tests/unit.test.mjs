import assert from "node:assert/strict";
import { spawn,spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync,readFileSync,rmSync,writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { localDay,shiftDay } from "../lib/dates.ts";
import { demoDay } from "../lib/domain.ts";
import { answer } from "../lib/planner.ts";
import { Store } from "../lib/store.ts";
import { hudSchema,mutation } from "../lib/validation.ts";

const clock = () => new Date(2026,5,24,13,12,0);
const write = (db,input) => db.mutate(mutation.parse(input));

test("strict schema, shared seed baseline and ten domains persist through reopen",async () => {
  const dir = mkdtempSync(join(tmpdir(),"jarvis-unit-"));
  const file = join(dir,"jarvis.db");
  let db = new Store(file,clock);
  try {
    const first = db.state();
    assert.deepEqual(first.metrics,{steps:8432,calories:620,minutes:720,miles:4.2});
    assert.equal(first.balance,1248032);
    assert.equal(first.monthChange,12.5);
    assert.deepEqual(first.spending.map(item => item.percent),[52,23,15,10]);
    assert.equal(first.weather.degrees,72);
    await write(db,{type:"chat",text:"Remember that the studio opens on Friday."});
    await write(db,{type:"addEvent",title:"Check studio",day:demoDay,time:"15:46"});
    const event = db.state().events.find(event => event.title==="Check studio");
    await write(db,{type:"completeEvent",id:event.id,value:true});
    await write(db,{type:"workout",workout:{day:demoDay,time:"15:50",title:"Walk",kind:"Walk",minutes:30,steps:400,calories:50,miles:1}});
    await write(db,{type:"transaction",transaction:{day:demoDay,title:"Client invoice",category:"Income",cents:10000,kind:"income"}});
    await write(db,{type:"progress",kind:"projects",id:1,value:92});
    await write(db,{type:"progress",kind:"goals",id:1,value:70});
    await write(db,{type:"milestone",id:1,value:3});
    await write(db,{type:"contact",name:"Kit",category:"Community",status:"Active",note:"Studio coordinator"});
    const person = db.state().contacts.at(-1);
    await write(db,{type:"interaction",id:person.id,kind:"Note",text:"Contacted for Friday."});
    await write(db,{type:"device",id:"door",value:0});
    await write(db,{type:"notification",id:6,decision:"read"});
    db.close();
    db = new Store(file,clock);
    const later = db.state();
    assert.equal(later.memories[0].text,"the studio opens on Friday.");
    assert.equal(later.messages.at(-1).role,"assistant");
    assert.equal(later.events.find(item => item.id===event.id).done,1);
    assert.equal(later.metrics.steps,8832);
    assert.equal(later.balance,1258032);
    assert.equal(later.projects[0].progress,92);
    assert.equal(later.goals[0].progress,70);
    assert.equal(later.milestones[0].current,3);
    assert.equal(later.interactions[0].contactId,person.id);
    assert.equal(later.devices.find(item => item.id==="door").value,0);
    assert.equal(later.notifications.find(item => item.id===6).read,1);
    await write(db,{type:"deleteEvent",id:event.id});
    await write(db,{type:"notification",id:6,decision:"dismiss"});
    assert.ok(!db.state().events.some(item => item.id===event.id));
    assert.ok(!db.state().notifications.some(item => item.id===6));
    const sqlite = new DatabaseSync(file);
    try {
      const tables = new Map(sqlite.prepare("PRAGMA table_list").all().map(row => [row.name,row.strict]));
      for (const name of ["memory_entries","schedule_events","chat_messages","fitness_logs","transactions","projects","goals","contacts","smart_home_devices","notifications"]) {
        assert.equal(tables.get(name),1,name);
      }
      assert.deepEqual(sqlite.prepare("PRAGMA integrity_check").all().map(row => row.integrity_check),["ok"]);
      sqlite.exec("PRAGMA foreign_keys=ON");
      assert.throws(() => sqlite.prepare("DELETE FROM projects WHERE id=1").run(),/FOREIGN KEY/);
      assert.throws(() => sqlite.prepare("DELETE FROM goals WHERE id=1").run(),/FOREIGN KEY/);
      assert.throws(() => sqlite.prepare("DELETE FROM contacts WHERE id=?").run(person.id),/FOREIGN KEY/);
    } finally { sqlite.close(); }
  } finally { db.close();rmSync(dir,{recursive:true,force:true}); }
});

test("an interrupted schema transaction reopens cleanly and a corrupt file is retained",async () => {
  const dir = mkdtempSync(join(tmpdir(),"jarvis-recovery-"));
  const file = join(dir,"interrupted.db");
  const script = `
    import {DatabaseSync} from "node:sqlite";
    import {schema} from "./lib/schema.ts";
    const database = new DatabaseSync(process.argv[1]);
    database.exec("PRAGMA journal_mode=WAL; BEGIN IMMEDIATE");
    database.exec(schema.split("CREATE TABLE chat_messages")[0]);
    process.stdout.write("DDL in progress");
    setInterval(() => {},500);
  `;
  const child = spawn(process.execPath,["--input-type=module","-e",script,file],{stdio:["ignore","pipe","inherit"]});
  const closed = once(child,"close");
  try {
    const signal = AbortSignal.timeout(4000);
    const [chunk] = await once(child.stdout,"data",{signal});
    assert.equal(chunk.toString(),"DDL in progress");
    child.kill();
    await closed;
    const recovered = new Store(file,clock);
    assert.equal(recovered.state().metrics.steps,8432);
    recovered.close();
    const broken = join(dir,"corrupt.db");
    const bytes = Buffer.from("not a database, preserve this file");
    writeFileSync(broken,bytes);
    assert.throws(() => new Store(broken,clock),/not a database/);
    assert.deepEqual(readFileSync(broken),bytes);
  } finally {
    if (child.exitCode===null && child.signalCode===null) child.kill();
    await closed;
    rmSync(dir,{recursive:true,force:true});
  }
});

test("planner recall, real dates, duplicate avoidance, atomic import and add-plan replay",async () => {
  const db = new Store(":memory:",clock);
  try {
    const tomorrow = shiftDay(localDay(clock()),1);
    await write(db,{type:"addEvent",title:"Booked",day:tomorrow,time:"09:00"});
    await write(db,{type:"chat",text:"Plan my day for tomorrow"});
    const plan = db.state().messages.at(-1);
    assert.equal(plan.day,tomorrow);
    assert.ok(!plan.plan.some(block => block.time==="09:00"));
    await Promise.all([write(db,{type:"addPlan",id:plan.id}),write(db,{type:"addPlan",id:plan.id})]);
    assert.equal(db.state().events.filter(event => event.day===tomorrow).length,6);
    await write(db,{type:"chat",text:"Remember that green tea is in the pantry."});
    await write(db,{type:"chat",text:"Remember that the manager is Quinn."});
    await write(db,{type:"chat",text:"Recall tea"});
    assert.match(db.state().messages.at(-1).text,/green tea/);
    assert.doesNotMatch(db.state().messages.at(-1).text,/Quinn/);
    const data = {memories:["One export memory."]};
    await write(db,{type:"import",provider:"Quizlet",data});
    await assert.rejects(write(db,{type:"import",provider:"Quizlet",data}),/already imported/);
    await assert.rejects(write(db,{type:"import",provider:"Quizlet",data:{memories:["lost if invalid",42]}}),/does not match/);
    assert.equal(db.state().memories.filter(memory => memory.text==="One export memory.").length,1);
    assert.equal(db.state().bridges.find(item => item.name==="Quizlet").records,1);
  } finally { db.close(); }
});

test("optional local planner uses fixed loopback and falls back on refused redirects, timeouts and invalid output",async ({mock}) => {
  const previous = process.env.JARVIS_OLLAMA_MODEL;
  process.env.JARVIS_OLLAMA_MODEL = "jarvis-fixture";
  let mode = "success";
  const stub = mock.method(globalThis,"fetch",async (url,options) => {
    assert.equal(url,"http://127.0.0.1:11434/api/chat");
    assert.equal(options.redirect,"error");
    assert.ok(options.signal instanceof AbortSignal);
    assert.ok(!options.body.includes("Private meeting"));
    if (mode==="redirect") throw new TypeError("redirect mode is set to error");
    if (mode==="timeout") throw new DOMException("deadline","TimeoutError");
    if (mode==="refused") throw new TypeError("connection refused");
    if (mode==="busy") return new Response(null,{status:503});
    const title = "Local model suggestion";
    const time = mode==="malformed" ? "29:12" : "08:20";
    return Response.json({message:{content:JSON.stringify({blocks:[{title,time,icon:"calendar"}]})}});
  });
  try {
    const run = () => answer("Plan my day for tomorrow",demoDay,
      [{id:1,day:"2026-06-25",time:"09:00",title:"Private meeting",icon:"calendar",done:0}],
      [],{degrees:72,condition:"Sunny",observed:"test"});
    assert.equal((await run()).plan[0].title,"Local model suggestion");
    for (const failure of ["redirect","timeout","refused","busy","malformed"]) {
      mode = failure;
      const reply = await run();
      assert.equal(reply.plan[0].title,"Morning Workout",failure);
      assert.ok(!reply.plan.some(block => block.time==="09:00"),failure);
    }
    assert.equal(stub.mock.callCount(),6);
  } finally {
    stub.mock.restore();
    if (previous===undefined) delete process.env.JARVIS_OLLAMA_MODEL;
    else process.env.JARVIS_OLLAMA_MODEL = previous;
  }
});

test("HUD payload is exact, bounded and only includes opt-in memories",async () => {
  const db = new Store(":memory:",clock);
  try {
    await write(db,{type:"chat",text:`Remember that ${"🤖".repeat(100)} is private.`});
    const memory = db.state().memories[0];
    assert.ok(!db.hud().cards[1].detail.includes("🤖"));
    await write(db,{type:"shareMemory",id:memory.id,value:true});
    const payload = hudSchema.parse(db.hud());
    assert.deepEqual(payload.cards.map(card => card.kind),["event","memory","home","notice"]);
    assert.ok(payload.cards[1].detail.includes("🤖"));
    assert.ok(payload.cards[1].detail.length<=120);
    assert.ok(payload.cards[1].detail.isWellFormed());
    assert.equal(payload.cards[2].urgent,false);
    await write(db,{type:"device",id:"garage",value:0});
    assert.equal(db.hud().cards[2].detail,"Garage open");
    assert.equal(db.hud().cards[2].urgent,true);
  } finally { db.close(); }
});

test("strict action validation rejects wrong types, dates, device ranges and extras",() => {
  for (const input of [
    {type:"clearNotifications",extra:true}, {type:"progress",kind:"projects; DROP TABLE goals",id:1,value:5},
    {type:"addEvent",day:"2026-02-30",time:"23:00",title:"Invalid"}, {type:"addEvent",day:demoDay,time:"24:00",title:"Invalid"},
    {type:"device",id:"thermostat",value:49}, {type:"device",id:"lights",value:2},
    {type:"chat",text:"\u202eHidden"}, {type:"budget",cents:12.5}, {type:"budget",cents:NaN},
    {type:"transaction",transaction:{day:demoDay,title:"Mismatch",category:"Income",cents:30,kind:"expense"}},
  ]) assert.equal(mutation.safeParse(input).success,false,JSON.stringify(input));
});

test("council rejects out-of-order aliases, unsupported rounds and oversized serialized submissions",() => {
  const dir = mkdtempSync(join(tmpdir(),"jarvis-review-"));
  const packet = join(dir,"packet.txt");
  const invoke = (round,alias) => spawnSync(process.execPath,["scripts/council.mjs",round,alias,packet,"--check"],{encoding:"utf8"});
  try {
    writeFileSync(packet,"Candidate architecture review.");
    assert.equal(invoke("25","sonnet").status,0);
    assert.equal(invoke("30","deepseek").status,0);
    assert.notEqual(invoke("24","deepseek").status,0);
    assert.notEqual(invoke("31","sonnet").status,0);
    assert.notEqual(invoke("25","neon").status,0);
    writeFileSync(packet,"é".repeat(6500));
    assert.match(invoke("25","sonnet").stderr,/under 10,999/);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

function rgb(hex) { return hex.slice(1).match(/../g).map(component => parseInt(component,16)); }
function brightness(components) {
  return components.map(value => value/255).map(value => value<=.04045 ? value/12.92 : ((value+.055)/1.055)**2.4)
    .reduce((total,value,index) => total+value*[.2126,.7152,.0722][index],0);
}
function contrast(fore,back) {
  const values = [brightness(rgb(fore)),brightness(rgb(back))].sort((a,b) => b-a);
  return (values[0]+.05)/(values[1]+.05);
}
test("WCAG AAA pairings cover the darkest text surfaces and HUD",() => {
  const css = readFileSync(new URL("../app/globals.css",import.meta.url),"utf8");
  const token = name => new RegExp(`--${name}:(#[a-f0-9]{6})`,"i").exec(css)[1];
  const chat = ["sky","chat-sky-mid","chat-sky-soft"].map(back => [token("chat-ink"),token(back)]);
  const ratios = [
    ...chat,
    [token("ink"),"#86d5f9"],[token("blue-ink"),"#cce7f8"],[token("muted"),"#d5edf9"],
    [token("ink"),"#f7fcff"],[token("muted"),"#f7fcff"],[token("blue-ink"),"#f7fcff"],
    ["#145b4d","#f7fcff"],["#842e47","#eaf5fc"],["#edf8fe","#132f44"],["#a4e0ff","#163950"],
  ].map(([fore,back]) => {
    const ratio = contrast(fore,back);
    assert.ok(ratio>=7,`${fore} on ${back} = ${ratio.toFixed(2)}:1`);
    return ratio;
  });
  assert.match(css,/prefers-reduced-transparency:reduce/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  if (process.env.JARVIS_CAPTURE==="1") {
    console.log(`WCAG AAA PASS: ${ratios.length}/${ratios.length} text pairs at or above 7:1; minimum ${Math.min(...ratios).toFixed(2)}:1.`);
    console.log(`Chat gradient: ${chat.map(([fore,back],index)=>`${fore} on ${back} = ${ratios[index].toFixed(2)}:1`).join("; ")}.`);
    const reference = ["#4fc0fc","#3a9bfc"];
    console.log(`Reference Chat pixel samples: ${reference.map(back=>`#ffffff on ${back} = ${contrast("#ffffff",back).toFixed(2)}:1`).join("; ")}.`);
  }
});
