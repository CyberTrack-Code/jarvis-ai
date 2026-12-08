import { chromium,expect,test } from "@playwright/test";
import { existsSync,writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { sse } from "../lib/agent/wire";
import type { State } from "../lib/domain";
import { Store } from "../lib/store";
import { runTool } from "../lib/agent/tools";

const base=`http://127.0.0.1:${process.env.JARVIS_TEST_PORT ?? 4319}`;
const turn=(payload:Record<string,unknown>,signal?:AbortSignal)=>fetch(base+"/api/chat",{
  method:"POST",headers:{Origin:base,"Content-Type":"application/json"},body:JSON.stringify({run:crypto.randomUUID(),...payload}),signal,
});
const snapshot=async ():Promise<State>=>(await fetch(base+"/api/workstation")).json();

test("aborting after a committed spending tool leaves one receipt and regenerating never repeats the write",async()=>{
  const run=crypto.randomUUID();
  const abort=new AbortController();
  const payload={run,text:"/log $13.61 Stream Abort Fixture under Wants"};
  const response=await turn(payload,abort.signal);
  let assistant:number|undefined;
  for await (const frame of sse(response.body!)) {
    const value=JSON.parse(frame.data);
    if (frame.event==="start") assistant=value.id;
    if (frame.event==="tool") {
      expect(value).toMatchObject({name:"log_transaction",status:"done"});
      abort.abort();break;
    }
  }
  expect(assistant).toBeTruthy();
  await expect.poll(async()=>(await snapshot()).messages.find(item=>item.id===assistant)?.status).toBe("stopped");
  expect((await turn(payload)).status).toBe(400);
  const follow=await turn({regenerate:assistant});
  const frames=[];
  for await (const frame of sse(follow.body!)) frames.push(frame.event);
  expect(frames).not.toContain("tool");
  expect((await snapshot()).transactions.filter(item=>item.title==="Stream Abort Fixture")).toHaveLength(1);
});

test("approval compare-and-set permits one outcome across concurrent approval and decline requests",async({request})=>{
  expect(process.env.JARVIS_TEST_DB_PATH).toBeTruthy();
  const db=new Store(process.env.JARVIS_TEST_DB_PATH!);
  const run=crypto.randomUUID();
  db.startTurn(run,"Approval race fixture");
  const {receipt}=runTool(db,run,1,{name:"log_transaction",args:{title:"Approval Race Fixture",day:db.state().today,cents:409,category:"Needs",kind:"expense"}},true);
  const decide=(approve:boolean)=>request.post("/api/chat",{headers:{Origin:base},data:{approval:receipt.id,approve}});
  try {
    expect((await decide(true)).status()).toBe(400);
    db.finishTurn(run,"Proposal retained on disconnect","stopped");
    const outcomes=await Promise.all([decide(true),decide(false),decide(true)]);
    expect(outcomes.map(outcome=>outcome.status()).sort()).toEqual([200,400,400]);
    const row=db.toolReceipts(run)[0];
    expect(["done","declined"]).toContain(row.status);
    expect(db.state().transactions.filter(item=>item.title==="Approval Race Fixture")).toHaveLength(row.status==="done"?1:0);
  } finally {db.close();}
});

test("live SSE emits distinct tokens before finish, supports stop and persists regenerated replies",async({page})=>{
  const answer=await turn({text:"/brief"});
  expect(answer.headers.get("content-type")).toContain("text/event-stream");
  const frames=[];
  for await (const frame of sse(answer.body!)) frames.push({event:frame.event,data:JSON.parse(frame.data),time:Date.now()});
  const deltas=frames.filter(frame=>frame.event==="delta");
  expect(deltas.length).toBeGreaterThan(10);
  expect(deltas.at(-1)!.time-deltas[0].time).toBeGreaterThan(80);
  expect(frames.at(-1)?.event).toBe("finish");
  const assistant=frames[0].data.id;
  await page.goto("/chat");
  await page.getByRole("button",{name:`Regenerate reply ${assistant}`}).click();
  await expect(page.getByRole("button",{name:/Regenerate reply/}).last()).toBeEnabled();
  expect((await snapshot()).messages.filter(item=>item.role==="user" && item.text==="/brief")).toHaveLength(1);
  const abort=new AbortController();
  const running=await turn({text:"/brief"},abort.signal);
  let stoppedId:number|undefined;
  for await (const frame of sse(running.body!)) {
    if (frame.event==="start") stoppedId=JSON.parse(frame.data).id;
    if (frame.event==="delta") {abort.abort();break;}
  }
  expect(stoppedId).toBeTruthy();
  await expect.poll(async()=>(await snapshot()).messages.find(item=>item.id===stoppedId)?.status).toBe("stopped");
  if (process.env.JARVIS_CAPTURE==="1") console.log(`Chat SSE PASS: HTTP ${answer.status} ${answer.headers.get("content-type")}; ${deltas.length} deltas over ${deltas.at(-1)!.time-deltas[0].time} ms before finish; stop persisted, regeneration preserved single prompt.`);
});

test("14 tool calls stream durable cross-app receipts",async()=>{
  const before=await snapshot();
  const title="Flagship Focus Slot";
  const commands=[
    [`schedule ${title} at 4:15 PM`,"create_schedule_event"],
    ["show my schedule","list_schedule_events"],[`complete ${title}`,"complete_task"],
    ["/remember Open the launch room at five","save_memory"],["recall launch room","search_memories"],
    ["log Flagship Walk for 18 min 240 steps","log_workout"],["fitness summary","get_fitness_summary"],
    ["/log $18.50 Flagship Lunch under Wants","log_transaction"],["money summary","get_money_summary"],
    ["set project Design System to 52%","update_project_progress"],["set milestone Reach $10,000 Savings to 4","update_goal_milestone"],
    ["set thermostat to 75","control_smart_home_device"],["note for Alex: Confirm arrival with Jarvis.","log_relationship_interaction"],
    ["/hud Meet near the entrance","push_hud_card"],
  ];
  const proof=[];
  for (const [text,name] of commands) {
    const response=await turn({text});
    expect(response.ok,text).toBeTruthy();
    const receipts=[];
    let deltas=0;
    let finish:string|undefined;
    for await (const frame of sse(response.body!)) {
      if (frame.event==="tool") receipts.push(JSON.parse(frame.data));
      if (frame.event==="delta" && JSON.parse(frame.data).text.length) deltas++;
      if (frame.event==="finish") finish=JSON.parse(frame.data).status;
    }
    expect(receipts,text).toEqual([expect.objectContaining({name,status:"done"})]);
    expect(deltas,text).toBeGreaterThan(1);
    expect(finish,text).toBe("finished");
    proof.push({name,deltas,finish,receipt:receipts[0].receipt});
  }
  const after=await snapshot();
  expect(after.events.find(row=>row.title===title)?.done).toBe(1);
  expect(after.memories.some(row=>row.text==="Open the launch room at five")).toBe(true);
  expect(after.metrics.steps).toBe(before.metrics.steps+240);
  expect(after.balance).toBe(before.balance-1850);
  expect(after.projects.find(row=>row.title==="Design System")?.progress).toBe(52);
  expect(after.milestones.find(row=>row.title==="Reach $10,000 Savings")?.current).toBe(4);
  expect(after.devices.find(row=>row.id==="thermostat")?.value).toBe(75);
  expect(after.interactions[0].text).toContain("arrival");
  expect(after.hud.cards.at(-1)?.detail).toContain("entrance");
  const last=after.messages.at(-1)!;
  const regen=await turn({regenerate:last.id});
  const frames=[];
  for await (const frame of sse(regen.body!)) frames.push(frame.event);
  expect(frames).not.toContain("tool");
  if (process.env.JARVIS_CAPTURE==="1") {
    writeFileSync(".runtime/screenshots/tool-wire.json",JSON.stringify(proof,null,2));
    for (const {name,deltas,finish,receipt} of proof) console.log(`SQLite tool ${name}: done, ${deltas} deltas, ${finish} | ${receipt}`);
    console.log(`SQLite tools PASS: ${proof.length}/14 live receipts; persisted calendar, memory, fitness +240 steps, balance -1850 cents, project 52%, goal 4/10, thermostat 75, contact note and HUD card; no replay on regeneration.`);
  }
});

test("palette works in HUD, runs a quick action, and the HUD switches live modes",async({page})=>{
  await page.setViewportSize({width:320,height:800});
  await page.goto("/hud");
  await expect(page.getByRole("heading",{name:"Glasses HUD"})).toBeVisible();
  await page.getByRole("button",{name:"Briefing",exact:true}).click();
  await expect(page.getByText("Budget pacing",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Minimal Eye-Line"}).click();
  await expect(page.getByText("Meet near the entrance",{exact:true})).toBeVisible();
  await page.keyboard.press("Control+k");
  const box=page.getByRole("textbox",{name:"Search anything"});
  await expect(box).toBeFocused();
  await box.fill("/brief");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/chat$/);
  await expect.poll(async()=>(await snapshot()).messages.filter(item=>item.role==="user" && item.text==="/brief").length).toBeGreaterThan(2);
});

test("CSV import and calendar import/export work through their normal controls",async({page})=>{
  await page.goto("/money");
  const before=(await snapshot()).transactions.length;
  await page.getByRole("button",{name:"Import CSV"}).click();
  let modal=page.getByRole("dialog");
  await modal.getByLabel("CSV statement file").setInputFiles({name:"bank.csv",mimeType:"text/csv",buffer:Buffer.from("Date,Description,Amount,Category\n2026-06-24,Connected CSV,-14.72,Wants\n")});
  await modal.getByRole("button",{name:"Import File"}).click();
  await expect(modal.getByRole("status")).toContainText("Processed 1 transactions");
  await modal.getByRole("button",{name:"Close dialog"}).click();
  expect((await snapshot()).transactions.length).toBe(before+1);
  await page.goto("/today");
  await page.getByRole("button",{name:"Import Calendar"}).click();
  modal=page.getByRole("dialog");
  const ics=["BEGIN:VCALENDAR","VERSION:2.0","BEGIN:VEVENT","UID:browser-fixture","DTSTART:20260624T123000","SUMMARY:Imported Calendar Event","END:VEVENT","END:VCALENDAR"].join("\r\n");
  await modal.getByLabel("iCalendar file").setInputFiles({name:"today.ics",mimeType:"text/calendar",buffer:Buffer.from(ics)});
  await modal.getByRole("button",{name:"Import File"}).click();
  await expect(modal.getByRole("status")).toContainText("Processed 1 events");
  await modal.getByRole("button",{name:"Close dialog"}).click();
  await expect(page.getByText("Imported Calendar Event",{exact:true})).toBeVisible();
  const href=await page.getByRole("link",{name:"Export Calendar (.ics)"}).getAttribute("href");
  const exported=await page.request.get(href!);
  expect(exported.headers()["content-type"]).toContain("text/calendar");
  expect(await exported.text()).toContain("SUMMARY:Imported Calendar Event");
});

test("HUD v2 denies wrong tokens and versions and bounds model-pushed cards",async({request})=>{
  const token=process.env.JARVIS_HUD_TOKEN || "test-only-hud-token-fixture-00000001";
  const path="/api/hud?version=2";
  expect((await request.get(path)).status()).toBe(401);
  expect((await request.get("/api/hud?version=12",{headers:{Authorization:`Bearer ${token}`}})).status()).toBe(400);
  const response=await request.get(path,{headers:{Authorization:`Bearer ${token}`}});
  const payload=await response.json();
  expect(payload.version).toBe(2);
  expect(payload.cards).toHaveLength(4);
  expect(payload.cards.every((card:{detail:string})=>card.detail.length<=120)).toBeTruthy();
  expect(payload.brief).toHaveProperty("overdue");
  expect(payload.system).toHaveProperty("cpu");
});

test("HUD voice requires a click, uses local Web Speech and renders a spoken synthetic reply",async({page})=>{
  await page.addInitScript(()=>{
    Object.assign(window,{jarvisVoiceStarts:0,jarvisVoiceSpoken:""});
    class Recognition {
      static async available(){return "available";}
      processLocally=false;
      onresult?: (event:unknown)=>void;
      onend?: ()=>void;
      start(){
        if (!this.processLocally) throw new Error("Cloud speech forbidden");
        const fixture=window as unknown as {jarvisVoiceStarts:number};
        fixture.jarvisVoiceStarts++;
        this.onresult?.({resultIndex:0,results:[[{transcript:"show my schedule"}]]});
      }
      abort(){this.onend?.();}
    }
    Object.defineProperty(window,"SpeechRecognition",{value:Recognition});
    Object.defineProperty(window,"SpeechSynthesisUtterance",{value:class { constructor(public text:string) {} }});
    Object.defineProperty(window,"speechSynthesis",{value:{
      getVoices:()=>[{lang:"en-US",localService:true}],
      cancel:()=>{},
      speak:(utterance:SpeechSynthesisUtterance)=>Object.assign(window,{jarvisVoiceSpoken:utterance.text}),
    }});
  });
  await page.goto("/hud");
  const starts=()=>page.evaluate(()=>(window as unknown as {jarvisVoiceStarts:number}).jarvisVoiceStarts);
  expect(await starts()).toBe(0);
  await page.getByRole("button",{name:"Voice replies off"}).click();
  await page.getByRole("button",{name:"HUD microphone"}).click();
  await expect(page.getByRole("textbox",{name:"HUD command",exact:true})).toHaveValue("show my schedule");
  expect(await starts()).toBe(1);
  await page.getByRole("button",{name:"Send HUD command"}).click();
  await expect.poll(()=>page.evaluate(()=>(window as unknown as {jarvisVoiceSpoken:string}).jarvisVoiceSpoken)).not.toBe("");
});

test("Windows voice route synthesizes real PCM and recognizes the authorized synthetic phrase",async({request})=>{
  test.skip(process.platform!=="win32","Requires installed Windows speech");
  expect((await request.post("/api/voice",{data:{kind:"speak",text:"check my schedule"}})).status()).toBe(403);
  const voice=await request.post("/api/voice",{headers:{Origin:base},data:{kind:"speak",text:"check my schedule"}});
  expect(voice.status()).toBe(200);
  expect(voice.headers()["content-type"]).toBe("audio/wav");
  const wave=await voice.body();
  expect(wave.subarray(0,4).toString()).toBe("RIFF");
  const recognition=await request.post("/api/voice",{headers:{Origin:base},data:{kind:"recognize",audio:wave.toString("base64")}});
  expect(recognition.status()).toBe(200);
  const result=await recognition.json();
  expect(result.text.toLowerCase()).toMatch(/schedule/);
  expect(result.confidence).toBeGreaterThan(.35);
});

test("mobile keyboard menu reaches all twelve screens and OpenRouter requires explicit Settings confirmation",async({page})=>{
  await page.setViewportSize({width:320,height:800});
  const screens={Home:"/",Fitness:"/fitness",Goals:"/goals",Money:"/money",Projects:"/projects",
    Relationships:"/relationships",Today:"/today",Chat:"/chat","Glasses HUD":"/hud","Smart Home":"/smart-home",Notifications:"/notifications",Settings:"/settings"};
  for (const [label,path] of Object.entries(screens)) {
    await page.goto("/");
    const more=page.getByRole("button",{name:"More",exact:true});
    await more.focus();await page.keyboard.press("Enter");
    const menu=page.getByRole("dialog",{name:"Workspace"});
    await expect(menu).toBeVisible();
    const choice=menu.getByRole("link",{name:label,exact:true});
    await choice.focus();await page.keyboard.press("Enter");
    await expect(page).toHaveURL(base+path);
  }
  const provider=page.getByLabel("Chat provider");
  await expect(page.getByText(/Only the location is sent to Open-Meteo/)).toBeVisible();
  await expect(page.getByLabel("Open-Meteo city or region")).toHaveValue("");
  const preferred=(await snapshot()).agentProvider;
  await provider.selectOption("openrouter");
  await page.getByRole("button",{name:"Save Chat Provider"}).click();
  const consent=page.getByRole("dialog",{name:"Enable OpenRouter?"});
  await expect(consent).toContainText("up to six recent messages");
  expect((await snapshot()).agentProvider).toBe(preferred);
  await consent.getByRole("button",{name:"Keep Current Provider"}).click();
  expect((await snapshot()).agentProvider).toBe(preferred);
  await page.getByRole("button",{name:"Save Chat Provider"}).click();
  await consent.getByRole("button",{name:"Enable OpenRouter",exact:true}).click();
  await expect.poll(async()=>(await snapshot()).agentProvider).toBe("openrouter");
  await provider.selectOption("offline");
  await page.getByRole("button",{name:"Save Chat Provider"}).click();
  await expect.poll(async()=>(await snapshot()).agentProvider).toBe("offline");
});

test("native Windows speech fallback captures a synthetic browser microphone feed",async({request})=>{
  test.skip(process.platform!=="win32","Requires installed Windows speech");
  const speech=await request.post("/api/voice",{headers:{Origin:base},data:{kind:"speak",text:"what is on my schedule today"}});
  expect(speech.status()).toBe(200);
  const original=await speech.body();
  const samples=Buffer.concat([Buffer.alloc(9600),original.subarray(44),Buffer.alloc(27000)]);
  const header=Buffer.from(original.subarray(0,44));
  header.writeUInt32LE(samples.length+36,4);
  header.writeUInt32LE(samples.length,40);
  const file=resolve(process.env.JARVIS_TEST_WORKDIR!,"voice-fixture.wav");
  writeFileSync(file,Buffer.concat([header,samples]));
  const installed=["C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(existsSync);
  const browser=await chromium.launch({executablePath:process.env.JARVIS_TEST_BROWSER ?? installed,args:[
    "--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream",`--use-file-for-fake-audio-capture=${file}`,
  ]});
  try {
    const page=await browser.newPage();
    await page.addInitScript(()=>{
      Object.defineProperty(window,"SpeechRecognition",{value:undefined});
      Object.defineProperty(window,"webkitSpeechRecognition",{value:undefined});
    });
    await page.goto(base+"/hud");
    const captured=page.waitForResponse(response=>response.url().endsWith("/api/voice"),{timeout:12000});
    await page.getByRole("button",{name:"HUD microphone"}).click();
    const recognition=await captured;
    expect(recognition.status(),await recognition.text()).toBe(200);
    expect((await recognition.json()).text).toMatch(/schedule/i);
    await expect(page.getByRole("textbox",{name:"HUD command",exact:true})).toHaveValue(/schedule/i,{timeout:16000});
  } finally {await browser.close();}
});

test("the visible Stop generating control stops an active Chat reply",async({page})=>{
  await page.goto("/chat");
  await page.getByRole("textbox",{name:"Message to Jarvis",exact:true}).fill("/brief");
  await page.getByRole("button",{name:"Send message to Jarvis"}).click();
  const control=page.getByRole("button",{name:"Stop generating"});
  await expect(control).toBeVisible();
  if (process.env.JARVIS_CAPTURE==="1") {
    await page.screenshot({path:".runtime/screenshots/chat-live-stop.png",animations:"disabled",caret:"initial"});
  }
  await control.click();
  await expect(page.getByText("Generation stopped",{exact:true}).last()).toBeVisible();
  await expect(page.getByText("Completed changes stay saved.",{exact:true}).last()).toBeVisible();
  await expect.poll(async()=>(await snapshot()).messages.at(-1)?.status).toBe("stopped");
});

test("Chat shows a failed tool pill and preserves the modeled device when validation rejects a value",async({page})=>{
  const before=(await snapshot()).devices.find(item=>item.id==="thermostat")?.value;
  await page.goto("/chat");
  await page.getByRole("textbox",{name:"Message to Jarvis",exact:true}).fill("set thermostat to 99");
  await page.getByRole("button",{name:"Send message to Jarvis"}).click();
  const result=page.locator(".assistant-bubble").last();
  await expect(result.locator(".tool-failed")).toContainText("50–90°F");
  await expect(result.locator(".tool-done")).toHaveCount(0);
  await expect.poll(async()=>(await snapshot()).devices.find(item=>item.id==="thermostat")?.value).toBe(before);
});

test("an expired tool proposal is rejected over HTTP from another browser context with no write",async({browser})=>{
  const db=new Store(process.env.JARVIS_TEST_DB_PATH!,()=>new Date(Date.now()-11*60000));
  const run=crypto.randomUUID();
  db.startTurn(run,"Old test proposal");
  const {receipt}=runTool(db,run,1,{name:"log_transaction",args:{title:"Expired Test Expense",day:db.state().today,cents:990,category:"Needs",kind:"expense"}},true);
  db.finishTurn(run,"Was proposed","stopped");
  const another=await browser.newContext({baseURL:base});
  try {
    const reply=await another.request.post("/api/chat",{headers:{Origin:base},data:{approval:receipt.id,approve:true}});
    expect(reply.status()).toBe(400);
    expect((await reply.json()).error).toContain("expired");
    expect((await snapshot()).transactions.some(item=>item.title==="Expired Test Expense")).toBeFalsy();
  } finally {await another.close();db.close();}
});
