import { existsSync,mkdirSync,mkdtempSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "@playwright/test";

const port = Number(process.env.JARVIS_TEST_PORT ?? 4319);
const baseURL = `http://127.0.0.1:${port}`;
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const edge = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const executablePath = process.env.JARVIS_TEST_BROWSER ?? [chrome,edge].find(path => existsSync(path));
const runtime = resolve(".runtime");
mkdirSync(runtime,{recursive:true});
const testData = process.env.JARVIS_TEST_WORKDIR ??= mkdtempSync(resolve(runtime,"browser-"));
process.env.JARVIS_TEST_DB_PATH=resolve(testData,"test.db");
const env = {
  JARVIS_PORT:String(port), JARVIS_DB_PATH:resolve(testData,"test.db"),
  JARVIS_HUD_TOKEN_FILE:resolve(testData,"hud-token"), JARVIS_HUD_TOKEN:"test-only-hud-token-fixture-00000001",
  JARVIS_OLLAMA_MODEL:"",
};

export default defineConfig({
  testDir:"./tests",testMatch:"*.spec.ts",outputDir:resolve(testData,"results"),workers:1,timeout:45000,retries:0,reporter:"list",
  use:{ baseURL, browserName:"chromium", launchOptions:{executablePath}, viewport:{width:1440,height:900} },
  webServer:{
    command:process.env.JARVIS_TEST_PRODUCTION==="1" ? "node scripts/serve.mjs" : "node scripts/serve.mjs --dev",
    url:baseURL,env,reuseExistingServer:false,timeout:60000,stdout:"pipe",stderr:"pipe",
  },
});
