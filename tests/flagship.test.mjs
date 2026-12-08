import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { Store } from "../lib/store.ts";
import { schema } from "../lib/schema.ts";
import { seed } from "../lib/seed.ts";
import { offlineCall } from "../lib/agent/offline.ts";
import { runTool,resolveTool } from "../lib/agent/tools.ts";
import { streamModel } from "../lib/agent/providers.ts";
import { bankStatement } from "../lib/connectors/bank.ts";
import { calendarExport,calendarImport } from "../lib/connectors/calendar.ts";
import { recall } from "../lib/memory/semantic.ts";
import { liveWeather } from "../lib/connectors/weather.ts";
import { pcmWave } from "../lib/connectors/voice.ts";
import { mutation } from "../lib/validation.ts";

const clock=()=>new Date(2026,5,24,13,12,0);
const write=(db,entry)=>db.mutate(mutation.parse(entry));

test("v1 migrations preserve state, version and private semantic contradiction history",async()=>{
  const dir=mkdtempSync(resolve(tmpdir(),"jarvis-migration-"));
  const file=resolve(dir,"jarvis.db");
  try {
    const old=new DatabaseSync(file);
    old.exec(schema);
    seed(old,"2026-06-24");
    old.exec("PRAGMA user_version=1; UPDATE projects SET progress=82 WHERE id=1;");
    old.close();
    const db=new Store(file,clock);
    try {
      assert.equal(db.state().projects[0].progress,82);
      assert.equal(db.state().metrics.steps,8432);
      db.startTurn("first","My favorite drink is coffee.");
      db.finishTurn("first","Saved","finished");
      db.startTurn("second","My favorite drink is now tea.");
      const found=recall(db.state().memories,"beverage");
      assert.equal(found[0].text,"My favorite drink is now tea");
      assert.equal(found[0].hud,0);
      assert.ok(found[0].confidence>.9);
      assert.ok(!db.state().memories.some(item=>item.text.includes("coffee")));
      assert.ok(!db.hud().cards.some(card=>card.detail.includes("tea")));
      const raw=new DatabaseSync(file);
      try {
        assert.equal(raw.prepare("PRAGMA user_version").get().user_version,2);
        assert.equal(raw.prepare("SELECT count(*) count FROM memory_entries WHERE active=0").get().count,1);
        assert.ok(raw.prepare("SELECT supersedes FROM memory_entries WHERE semantic_key=? AND active=1").get("preference:drink").supersedes);
      } finally {raw.close();}
    } finally {db.close();}
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test("all 14 named operations dispatch against real tables and tools maintain an approval boundary",()=>{
  const db=new Store(":memory:",clock);
  try {
    db.startTurn("workbench","Start tools");
    const commands=[
      ["schedule Deep Work Block at 3 PM today","create_schedule_event"],["Show my schedule","list_schedule_events"],
      ["complete Deep Work Block","complete_task"],["remember that the door code stays private","save_memory"],
      ["recall door code","search_memories"],["log Evening Walk for 26 min 1200 steps","log_workout"],
      ["fitness summary","get_fitness_summary"],["/log $18.50 Lunch under Wants","log_transaction"],
      ["money summary","get_money_summary"],["set project OceanLoop AI Platform to 71%","update_project_progress"],
      ["set milestone Reach $10,000 Savings to 3","update_goal_milestone"],["set thermostat to 74","control_smart_home_device"],
      ["note for Alex: Discuss summer plans.","log_relationship_interaction"],["/hud Turn right at the library","push_hud_card"],
    ];
    const seen=commands.map(([input,name],index)=>{
      const call=offlineCall(input,"2026-06-24");
      assert.equal(call?.name,name,input);
      const result=runTool(db,"workbench",index,call,false);
      assert.equal(result.receipt.status,"done",`${input}: ${result.output}`);
      return result;
    });
    assert.equal(new Set(seen.map(item=>item.receipt.name)).size,14);
    const proposed=runTool(db,"workbench",15,{name:"control_smart_home_device",args:{id:"door",value:0}},true);
    assert.equal(proposed.receipt.status,"proposed");
    assert.equal(db.state().devices.find(item=>item.id==="door").value,1);
    assert.throws(()=>resolveTool(db,proposed.receipt.id,true),/reply finishes/);
    db.finishTurn("workbench","Done","finished");
    resolveTool(db,proposed.receipt.id,true);
    assert.throws(()=>resolveTool(db,proposed.receipt.id,true),/no longer available/);
    const state=db.state();
    assert.equal(state.devices.find(item=>item.id==="door").value,0);
    assert.equal(state.devices.find(item=>item.id==="thermostat").value,74);
    assert.equal(state.events.find(item=>item.title==="Deep Work Block").done,1);
    assert.equal(state.metrics.steps,9632);
    assert.equal(state.transactions.find(item=>item.title==="Lunch").cents,-1850);
    assert.equal(state.projects[0].progress,71);
    assert.equal(state.milestones[0].current,3);
    assert.match(state.interactions[0].text,/summer plans/);
    assert.match(state.hud.cards[3].detail,/library/);
  } finally {db.close();}
});

test("Ollama NDJSON and OpenRouter SSE stream text and deliver complete typed tool arguments",async({mock})=>{
  for (const type of ["ollama","openrouter"]) {
    let count=0;
    const encode=item=>type==="openrouter" ? `data: ${JSON.stringify(item)}\r\n\r\n` : JSON.stringify(item)+"\n";
    const done=type==="openrouter" ? "data: [DONE]\r\n\r\n" : '{"done":true}\n';
    const delta=value=>type==="openrouter" ? {choices:[{delta:value}]} : {message:value};
    const stub=mock.method(globalThis,"fetch",async(url,options)=>{
      count++;
      const body=JSON.parse(options.body);
      assert.equal(body.stream,true);
      assert.equal(options.redirect,"error");
      assert.match(url,type==="ollama"?/127\.0\.0\.1:11434/:/^https:\/\/openrouter\.ai/);
      if (count===1) {
        assert.ok(body.tools.find(item=>item.function.name==="get_money_summary"));
        const frames=type==="openrouter" ? [
          {tool_calls:[{index:0,id:"example",function:{name:"get_money_summary",arguments:"{"}}]},
          {tool_calls:[{index:0,function:{arguments:"}"}}]},
        ] : [{tool_calls:[{function:{name:"get_money_summary",arguments:{}}}]}];
        return new Response(frames.map(value=>encode(delta(value))).join("")+done);
      }
      assert.equal(body.messages.at(-1).content,"Balance is 12");
      return new Response([encode(delta({content:"Balance "})),encode(delta({content:"is **12**."}))].join("")+done);
    });
    try {
      const chunks=[];
      await streamModel({type,model:"test-fixture",key:"fixture-not-a-secret"},"How’s cashflow?","2026-06-24",new AbortController().signal,
        value=>chunks.push(value),(name,args)=>{assert.equal(name,"get_money_summary");assert.deepEqual(args,{});return "Balance is 12";});
      assert.deepEqual(chunks,["Balance ","is **12**."]);
      assert.equal(count,2);
    } finally {stub.mock.restore();}
  }
});

test("truncated or invalid provider streams never execute their incomplete tool calls",async({mock})=>{
  const proposal={id:"fixture",index:0,function:{name:"control_smart_home_device",arguments:'{"id":"door","value":0}'}};
  const chunk=`data: ${JSON.stringify({choices:[{delta:{tool_calls:[proposal]}}]})}\n\n`;
  let payload=chunk;
  let calls=0;
  const fake=mock.method(globalThis,"fetch",async()=>new Response(payload));
  const run=()=>streamModel({type:"openrouter",model:"fixture",key:"fixture-not-a-secret"},"change the modeled door",
    "2026-06-24",new AbortController().signal,()=>{},()=>{calls++;return "unexpected";});
  try {
    await assert.rejects(run(),/closed without a complete response/);
    payload=chunk+"data: {truncated\n\n";
    await assert.rejects(run(),SyntaxError);
    payload=chunk+"data: [DONE]\n\n";
    fake.mock.mockImplementation(async()=>new Response(chunk+"data: [DONE]\n\n"));
    await assert.rejects(run(),/Tool limit reached/);
    assert.equal(calls,1);
  } finally {fake.mock.restore();}
});

test("expired proposals cannot write, while uncommitted compound tool writes leave no receipt",()=>{
  let now=clock();
  const db=new Store(":memory:",()=>now);
  try {
    db.startTurn("expiry","Possible thermostat change");
    const proposal=runTool(db,"expiry",1,{name:"control_smart_home_device",args:{id:"thermostat",value:76}},true);
    assert.equal(proposal.receipt.status,"proposed");
    assert.throws(()=>db.recordTool("expiry",2,"update_goal_milestone",{},"not committed","done",
      {type:"milestone",id:1,value:1000}));
    assert.equal(db.toolReceipts("expiry").length,1);
    assert.equal(db.state().milestones[0].current,2);
    db.finishTurn("expiry","Was proposed","stopped");
    now=new Date(now.getTime()+600001);
    assert.throws(()=>resolveTool(db,proposal.receipt.id,true),/expired/);
    assert.equal(db.state().devices.find(item=>item.id==="thermostat").value,72);
    assert.match(db.toolReceipts("expiry")[0].receipt,/expired/);
  } finally {db.close();}
});

test("CSV and iCalendar support escaped data, deduplication, timezones and atomic storage",async()=>{
  const db=new Store(":memory:",clock);
  try {
    const bank=bankStatement('Date,Description,Amount,Category\r\n06/24/2026,"Cafe, NYC",-18.50,Wants\r\n2026-06-24,Refund,$5.00,\r\n');
    await write(db,bank);
    await assert.rejects(write(db,bank),/already imported/);
    assert.equal(db.state().transactions.find(item=>item.title==="Cafe, NYC").cents,-1850);
    assert.throws(()=>bankStatement("Date,Description,Amount\n13/41/2026,Bad,2"),/row 2/);
    const original=db.state().transactions.length;
    assert.throws(()=>bankStatement("Date,Description,Amount,Currency\n2026-06-24,Valid,-4,USD\n2026-06-24,Invalid,-2,EUR"),/row 3.*USD/);
    assert.throws(()=>bankStatement('Date,Description,Amount\n2026-06-24,Comma,"-15,20"'),/USD decimal/);
    assert.throws(()=>bankStatement("Date,Description,Amount\n2026-06-24,Too large,999999999"),/limit/);
    assert.equal(db.state().transactions.length,original);
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","BEGIN:VEVENT","UID:meeting@fixture","DTSTART;TZID=America/New_York:20260624T143000","SUMMARY:Demo\\, Test","END:VEVENT","END:VCALENDAR"];
    const calendar=calendarImport(lines.join("\r\n"));
    assert.throws(()=>calendarImport(lines.join("\r\n").replace("SUMMARY:", "RRULE:FREQ=SECONDLY\r\nSUMMARY:")),/finite COUNT or UNTIL/);
    assert.throws(()=>calendarImport(lines.join("\r\n").replace("SUMMARY:", "RRULE:FREQ=DAILY;COUNT=65\r\nSUMMARY:")),/more than 64/);
    await write(db,calendar);await write(db,calendar);
    assert.equal(db.state().events.filter(row=>row.title==="Demo, Test").length,1);
    const exported=calendarExport(db.state().events,clock());
    assert.match(exported,/BEGIN:VCALENDAR/);
    assert.ok(calendarImport(exported).rows.some(row=>row.title==="Demo, Test"));
  } finally {db.close();}
});

test("weather opt-in avoids requests by default and cache is isolated by normalized city",async({mock})=>{
  const db=new Store(":memory:",clock);
  let city="Boston";
  let bad=false;
  const fetcher=mock.method(globalThis,"fetch",async location=>{
    const url=new URL(location);
    if (url.hostname==="geocoding-api.open-meteo.com") {
      assert.equal(url.searchParams.get("name"),city);
      return Response.json({results:[{name:bad?"<img src=x onerror=1>":city,latitude:42,longitude:-71}]});
    }
    assert.equal(url.hostname,"api.open-meteo.com");
    return Response.json({current:{temperature_2m:46,weather_code:3,time:"2026-06-24T13:00"}});
  });
  try {
    await liveWeather(db);
    assert.equal(fetcher.mock.callCount(),0);
    assert.equal(db.weather().degrees,72);
    await write(db,{type:"weatherCity",city});
    await liveWeather(db,true);
    assert.match(db.weather().observed,/Boston/);
    city="London";bad=true;
    await write(db,{type:"weatherCity",city});
    await liveWeather(db,true);
    assert.equal(db.weather().degrees,72);
    assert.doesNotMatch(db.weather().observed,/Boston|img/);
    await write(db,{type:"weatherCity",city:"boston"});
    assert.match(db.weather().observed,/Boston/);
  } finally {fetcher.mock.restore();db.close();}
});

test("cloud provider cannot be selected implicitly and invalid tool values retain failure receipts",async()=>{
  const {providerFor}=await import("../lib/agent/providers.ts");
  const previous=process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY="fixture-not-a-secret";
  try {
    assert.notEqual(providerFor("auto")?.type,"openrouter");
    assert.equal(providerFor("offline"),undefined);
    assert.equal(providerFor("openrouter")?.type,"openrouter");
  } finally {
    if (previous===undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY=previous;
  }
  const db=new Store(":memory:",clock);
  try {
    db.startTurn("malformed","Use a device control");
    for (const [index,args] of [{id:"unknown",value:1},{id:"lights",value:9},{id:"thermostat",value:101}].entries()) {
      const failed=runTool(db,"malformed",index,{name:"control_smart_home_device",args},false);
      assert.equal(failed.receipt.status,"failed");
      assert.doesNotMatch(failed.output,/^Set /);
    }
    assert.equal(db.state().devices.find(row=>row.id==="lights").value,1);
    assert.equal(pcmWave(Buffer.from("RIFF bad data")),false);
  } finally {db.close();}
});
