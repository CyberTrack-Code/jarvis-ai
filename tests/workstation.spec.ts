import { mkdirSync,writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { expect,test,type Page } from "@playwright/test";
import { hudSchema } from "../lib/validation";

const origin = `http://127.0.0.1:${process.env.JARVIS_TEST_PORT ?? 4319}`;
const token = "test-only-hud-token-fixture-00000001";
const screens = ["","chat","smart-home","today","money","fitness","projects","goals","relationships","notifications","hud","settings"];

async function checkLayout(page:Page) {
  return page.evaluate(() => {
    const inner = document.getElementById("work-area");
    const rail = document.querySelector(".rail")?.getBoundingClientRect();
    const bubble = document.querySelector(".user-bubble");
    const horizontal = document.documentElement.scrollWidth>window.innerWidth || (inner && inner.scrollWidth>inner.clientWidth);
    const selector = "button:not([hidden]),a[href]:not(.skip-link),input:not([type=hidden]),select,textarea,summary";
    const controls = Array.from(document.querySelectorAll<HTMLElement>(selector)).map(element => ({
      rect:element.getBoundingClientRect(),pane:inner?.contains(element) ? inner.getBoundingClientRect() : null,
      label:(element.getAttribute("aria-label") || element.textContent || element.tagName).trim(),
    })).filter(({rect}) => rect.width>2 && rect.height>2);
    const gaps:string[] = [];
    let minimum=Infinity;
    controls.forEach((first,index) => {
      for (const second of controls.slice(index+1)) {
        const crossPane = Boolean(first.pane)!==Boolean(second.pane);
        const vertical = ({rect,pane}:typeof first) => crossPane && pane
          ? [Math.max(rect.top,pane.top),Math.min(rect.bottom,pane.bottom)] : [rect.top,rect.bottom];
        const [firstTop,firstBottom] = vertical(first);
        const [secondTop,secondBottom] = vertical(second);
        if (firstTop>=firstBottom || secondTop>=secondBottom) continue;
        const x = Math.max(first.rect.left-second.rect.right,second.rect.left-first.rect.right);
        const y = Math.max(firstTop-secondBottom,secondTop-firstBottom);
        minimum=Math.min(minimum,Math.max(x,y));
        if (Math.max(x,y)<8) gaps.push(`${first.label} / ${second.label}: ${Math.max(x,y).toFixed(2)}px`);
      }
    });
    return {horizontal,gaps,controls:controls.length,minimum:Number.isFinite(minimum)?minimum:null,
      rail:rail ? rail.width/window.innerWidth*100 : 0,chatInk:bubble ? getComputedStyle(bubble).color : null};
  });
}

for (const [width,height] of [[1440,900],[320,800]]) {
  test(`all twelve screens at ${width}×${height} keep 8 px gaps and fit the viewport`,async ({page}) => {
    await page.setViewportSize({width,height});
    const measurements=[];
    for (const screen of screens) {
      await page.goto(`/${screen}`);
      await expect(page.getByRole("heading",{level:1})).toBeVisible();
      const result = await checkLayout(page);
      measurements.push({screen:screen || "home",...result});
      expect(result.controls,screen).toBeGreaterThan(0);
      expect(result.horizontal,screen).toBeFalsy();
      expect(result.gaps,screen).toEqual([]);
      if (screen==="chat") expect(result.chatInk).toBe("rgb(8, 37, 58)");
      if (process.env.JARVIS_CAPTURE === "1") {
        mkdirSync(".runtime/screenshots",{recursive:true});
        await page.screenshot({path:`.runtime/screenshots/${screen || "home"}-${width}.png`,fullPage:true,animations:"disabled",caret:"initial"});
      }
    }
    if (process.env.JARVIS_CAPTURE==="1") {
      writeFileSync(`.runtime/screenshots/layout-${width}.json`,JSON.stringify(measurements,null,2));
      const clearance=Math.min(...measurements.map(({minimum})=>minimum ?? Infinity));
      const controls=measurements.reduce((total,screen)=>total+screen.controls,0);
      console.log(`Layout ${width}x${height} PASS: ${measurements.length} screens, ${controls} control instances, 0 overlaps, 0 overflow, minimum gap ${clearance.toFixed(2)}px; rail ${measurements[0].rail.toFixed(2)}%; rendered Chat ink ${measurements[1].chatInk}.`);
    }
  });
}

test("home renders seeded data, keeps requests local and supports keyboard search",async ({page}) => {
  const remote:string[] = [];
  const errors:string[] = [];
  page.on("request",request => {if (!request.url().startsWith(origin)) remote.push(request.url());});
  page.on("pageerror",error => errors.push(error.message));
  page.on("console",message => {
    if (message.type()==="error" && /hydration|Content Security Policy/i.test(message.text())) errors.push(message.text());
  });
  await page.goto("/");
  for (const value of ["8,432","620","12 hr","72°","Sunny","Connected Apps"]) await expect(page.getByText(value,{exact:true})).toBeVisible();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("searchbox").or(page.getByRole("textbox",{name:"Search anything"}));
  await expect(search).toBeFocused();
  await search.fill("OceanLoop");
  await expect(page.getByRole("button",{name:/OceanLoop AI Platform/})).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog",{name:"OceanLoop AI Platform"})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(remote).toEqual([]);
  expect(errors).toEqual([]);
});

test("chat saves and recalls text, imports tomorrow into Today and survives refresh",async ({page}) => {
  await page.goto("/chat");
  const message = page.getByRole("textbox",{name:"Message to Jarvis"});
  await message.fill("Remember that Cedar Lantern is in the garage.");
  await page.getByRole("button",{name:"Send message to Jarvis"}).click();
  await expect(page.getByText("I’ll remember: Cedar Lantern is in the garage.",{exact:true})).toBeVisible();
  await message.fill("Recall lantern");
  await message.press("Enter");
  await expect(page.getByText("• Cedar Lantern is in the garage.",{exact:true})).toBeVisible();
  const markup = '<img src="/inert-marker" onerror="window.jarvisUnexpected=true">';
  await message.fill(`Remember that ${markup}`);
  await expect(page.getByRole("button",{name:"Send message to Jarvis"})).toBeEnabled();
  await message.press("Enter");
  await expect(page.getByText(markup,{exact:true})).toBeVisible();
  await expect(page.locator('img[src="/inert-marker"]')).toHaveCount(0);
  await message.fill("Plan My Day For Tomorrow");
  await expect(page.getByRole("button",{name:"Send message to Jarvis"})).toBeEnabled();
  await message.press("Enter");
  const plan = page.getByRole("button",{name:"Add To Calendar"}).last();
  await plan.click();
  await page.getByRole("button",{name:"View In Calendar"}).last().click();
  await expect(page).toHaveURL(/\/today\?day=\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByText("Morning Workout",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Complete Morning Workout"}).click();
  await expect(page.getByRole("progressbar",{name:"Task completion"})).toHaveAttribute("aria-valuenow","17");
  await page.reload();
  await expect(page.getByRole("button",{name:"Reopen Morning Workout"})).toBeVisible();
});

test("a reload while the mutation response is pending shows committed calendar state",async ({page}) => {
  await page.goto("/today");
  let upstreamReady:()=>void = () => {};
  let release:()=>void = () => {};
  const committed = new Promise<void>(resolve => {upstreamReady=resolve;});
  const holdResponse = new Promise<void>(resolve => {release=resolve;});
  await page.route("**/api/workstation",async route => {
    if (route.request().method()!=="POST") return route.continue();
    const upstream = await route.fetch();
    if (!upstream.ok()) return route.fulfill({response:upstream});
    upstreamReady();
    await holdResponse;
    await route.abort().catch(() => {});
  },{times:1});
  await page.getByRole("button",{name:"Complete Call Family"}).click();
  try {
    await committed;
    await page.reload();
    await expect(page.getByRole("button",{name:"Reopen Call Family"})).toBeVisible();
  } finally { release(); }
});

test("fitness, money, projects, goals, contacts, notices and settings mutate in the browser",async ({page}) => {
  await page.goto("/");
  await page.getByRole("button",{name:"Start Workout"}).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Workout name").fill("Lunch Walk");
  await dialog.getByLabel("Steps").fill("350");
  await dialog.getByLabel("Calories").fill("40");
  await dialog.getByRole("button",{name:"Save Workout"}).click();
  await expect(page.getByText("Lunch Walk",{exact:true})).toBeVisible();
  await page.getByRole("link",{name:"Home",exact:true}).click();
  await expect(page.getByText("8,782",{exact:true})).toBeVisible();

  await page.getByRole("link",{name:"Money",exact:true}).click();
  await expect(page.getByText("$12,480.32",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Deposit",exact:true}).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount ($)",{exact:true}).fill("50.12");
  await dialog.getByRole("button",{name:"Save Deposit"}).click();
  await expect(page.getByText("$12,530.44",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Needs 52%"}).click();
  await expect(page.getByText("Grocery Store",{exact:true})).toBeVisible();
  await expect(page.getByText("Salary",{exact:true})).toHaveCount(0);

  await page.goto("/projects");
  await page.getByRole("button",{name:/OceanLoop AI Platform/}).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("slider",{name:"Project progress"}).press("End");
  await dialog.getByRole("button",{name:"Save Progress"}).click();
  await expect(page.getByRole("button",{name:/OceanLoop AI Platform/})).toContainText("100%");
  await page.getByRole("button",{name:"Files",exact:true}).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Attach a local file").setInputFiles({name:"local.txt",mimeType:"text/plain",buffer:Buffer.from("Jarvis project artifact")});
  await dialog.getByRole("button",{name:"Attach File"}).click();
  const file = dialog.getByRole("link",{name:"local.txt"});
  await expect(file).toBeVisible();
  const download = await page.request.get((await file.getAttribute("href"))!);
  expect(await download.text()).toBe("Jarvis project artifact");
  expect(download.headers()["content-type"]).toBe("application/octet-stream");

  await page.goto("/goals");
  await page.getByRole("button",{name:"Increase Reach $10,000 Savings"}).click();
  await expect(page.getByText("3/10",{exact:true})).toBeVisible();

  await page.goto("/relationships");
  await page.getByRole("button",{name:"Add Contact",exact:true}).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name",{exact:true}).fill("River");
  await dialog.getByLabel("Category").selectOption("Community");
  await dialog.getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByText("River",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:/River/}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Add Note",exact:true}).click();
  await page.getByRole("dialog").getByLabel("Interaction notes").fill("Met during the Sunday cleanup.");
  await page.getByRole("dialog").getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByText("Met during the Sunday cleanup.",{exact:true})).toBeVisible();

  await page.goto("/notifications");
  await page.getByRole("button",{name:"Dismiss Money notification"}).click();
  await expect(page.getByText("Salary Deposited",{exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Clear All",exact:true}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Clear All",exact:true}).click();
  await expect(page.getByText("You’re all caught up.",{exact:true})).toBeVisible();

  await page.goto("/settings");
  await page.getByLabel("Degrees (°F)",{exact:true}).fill("68");
  await page.getByLabel("Conditions").selectOption("Cloudy");
  await page.getByRole("button",{name:"Save Weather"}).click();
  await expect(page.getByRole("status")).toContainText("Saved");
  await page.getByRole("link",{name:"Home",exact:true}).click();
  await expect(page.getByText("68°",{exact:true})).toBeVisible();
});

test("HUD auth, loopback headers, validation, SSE updates and preview",async ({page,request}) => {
  const path = "/api/hud";
  const headers = {Authorization:`Bearer ${token}`};
  expect((await request.get(path)).status()).toBe(401);
  expect((await request.get(path,{headers:{Authorization:"Bearer incorrect"}})).status()).toBe(401);
  expect((await request.get(path,{headers:{...headers,Origin:"https://other.invalid"}})).status()).toBe(403);
  expect((await request.get(path,{headers:{...headers,Host:"other.invalid"}})).status()).toBe(403);
  expect((await request.post("/api/workstation",{data:{type:"clearNotifications"}})).status()).toBe(403);
  expect((await request.post("/api/workstation",{headers:{Origin:origin,"Sec-Fetch-Site":"cross-site"},data:{type:"clearNotifications"}})).status()).toBe(403);
  expect((await request.post("/api/workstation",{headers:{Origin:origin},data:{type:"device",id:"thermostat",value:200}})).status()).toBe(400);
  expect((await request.post("/api/workstation",{headers:{Origin:origin},data:{type:"chat",text:"x".repeat(381000)}})).status()).toBe(400);
  const snapshot = await request.get(path,{headers});
  expect(snapshot.ok()).toBeTruthy();
  const raw = await snapshot.text();
  expect(raw).not.toContain(token);
  expect(hudSchema.parse(JSON.parse(raw)).cards).toHaveLength(4);

  const streaming = fetch(origin+path+"?stream=1",{headers,signal:AbortSignal.timeout(10000)});
  const response = await streaming;
  expect(response.headers.get("content-type")).toContain("text/event-stream");
  const reader = response.body!.getReader();
  try {
    const decoder = new TextDecoder();
    let pending = "";
    const readCards = async () => {
      while (!pending.includes("\n\n")) {
        const chunk = await reader.read();
        if (chunk.done) throw new Error("HUD stream closed before a complete message");
        pending += decoder.decode(chunk.value,{stream:true});
      }
      const end = pending.indexOf("\n\n");
      const message = pending.slice(0,end);
      pending = pending.slice(end+2);
      const data = /^data: (.+)$/m.exec(message)?.[1];
      return hudSchema.parse(JSON.parse(data!));
    };
    expect((await readCards()).cards[2].detail).toContain("Everything");
    await page.goto("/smart-home");
    await page.getByRole("button",{name:"Toggle Front Door"}).click();
    expect((await readCards()).cards[2]).toMatchObject({urgent:true,detail:"Front door unlocked"});
  } finally { await reader.cancel(); }
  await page.getByRole("button",{name:"Meta Glasses HUD Mode"}).click();
  await expect(page.getByRole("heading",{name:"Glasses HUD",exact:true})).toBeVisible();
  await expect(page.getByText("Front door unlocked",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Exit HUD"}).click();
  await expect(page.getByRole("heading",{name:"Smart Home",exact:true})).toBeVisible();

  const hostResult = await new Promise<number>((resolve,reject) => {
    httpRequest(origin+path,{headers:{Host:"localhost:4319",Authorization:`Bearer ${token}`}},result => {
      result.resume();resolve(result.statusCode ?? 0);
    }).on("error",reject).end();
  });
  expect(hostResult).toBe(403);
  if (process.env.JARVIS_CAPTURE==="1") console.log("HUD relay PASS: missing/invalid bearer 401; foreign Origin, foreign Host and localhost alias 403; SSE update: Front door unlocked.");
});

test("HUD refuses a fifth stream and releases a slot after disconnect",async () => {
  const open = () => fetch(origin+"/api/hud?stream=1",{
    headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(10000),
  });
  const streams = await Promise.all(Array.from({length:4},open));
  try {
    expect(streams.map(stream => stream.status)).toEqual([200,200,200,200]);
    const rejected = await open();
    expect(rejected.status).toBe(429);
    await rejected.text();
    await streams[0].body!.cancel();
    await expect.poll(async () => {
      const replacement = await open();
      await replacement.body!.cancel();
      return replacement.status;
    }).toBe(200);
  } finally {
    await Promise.all(streams.map(stream => stream.body?.cancel().catch(() => {})));
  }
});

test("mobile More dock, modal spacing and reduced preferences",async ({page}) => {
  await page.setViewportSize({width:320,height:800});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  await page.getByRole("button",{name:"More",exact:true}).click();
  const dialog = page.getByRole("dialog",{name:"Workspace"});
  await expect(dialog).toBeVisible();
  for (let step=0;step<15;step++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate(element => element.contains(document.activeElement) || document.activeElement===document.body)).toBeTruthy();
  }
  await dialog.getByRole("link",{name:"Today",exact:true}).click();
  await page.getByRole("button",{name:"Add Task",exact:true}).click();
  await expect(page.getByRole("dialog",{name:"Add Task"})).toBeVisible();
  await page.getByLabel("Task name").fill("Call the studio");
  await page.getByRole("button",{name:"Save Task"}).click();
  await expect(page.getByText("Call the studio",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Delete Call the studio"}).click();
  await expect(page.getByText("Call the studio",{exact:true})).toHaveCount(0);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-transparency",value:"reduce"}]});
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-transparency: reduce)").matches)).toBeTruthy();
  const fallback = await page.locator(".week-panel").evaluate(element => ({
    filter:getComputedStyle(element).backdropFilter,
    background:getComputedStyle(element).backgroundColor,
  }));
  expect(fallback).toEqual({filter:"none",background:"rgb(247, 252, 255)"});
  if (process.env.JARVIS_CAPTURE==="1") await page.screenshot({
    path:".runtime/screenshots/today-320-reduced-transparency.png",fullPage:true,animations:"disabled",caret:"initial",
  });
});
