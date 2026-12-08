import { z } from "zod";
import { json,readJson,trustedRequest } from "../../../lib/http.ts";
import { InputError,store } from "../../../lib/store.ts";
import { mutation } from "../../../lib/validation.ts";
import { bankStatement } from "../../../lib/connectors/bank.ts";
import { calendarExport,calendarImport } from "../../../lib/connectors/calendar.ts";
import { liveWeather } from "../../../lib/connectors/weather.ts";
import { telemetry } from "../../../lib/connectors/system.ts";

export const dynamic="force-dynamic";
const input=z.strictObject({kind:z.enum(["bank","calendar","weather"]),content:z.string().max(250000)});
export async function GET(request:Request) {
  if (!trustedRequest(request)) return json({error:"Loopback request required."},403);
  const mode=new URL(request.url).searchParams.get("kind");
  const db=store();
  if (mode==="calendar") return new Response(calendarExport(db.state().events,db.now()),{headers:{
    "Cache-Control":"no-store","Content-Type":"text/calendar; charset=utf-8","Content-Disposition":"attachment; filename=jarvis-calendar.ics",
  }});
  if (mode==="weather") {await liveWeather(db);return json(db.weather());}
  if (mode==="system") return json(telemetry());
  return json({error:"Choose a supported connector."},400);
}
export async function POST(request:Request) {
  if (!trustedRequest(request,true)) return json({error:"Same-origin loopback request required."},403);
  try {
    const parsed=input.safeParse(await readJson(request));
    if (!parsed.success) return json({error:"Choose a supported import file or city."},400);
    const {kind,content}=parsed.data;
    const value=kind==="bank" ? bankStatement(content) : kind==="calendar" ? calendarImport(content) : {type:"weatherCity",city:content.trim()};
    const action=mutation.safeParse(value);
    if (!action.success) return json({error:"Check the imported fields and try again."},400);
    const db=store();
    await db.mutate(action.data);
    if (kind==="weather") await liveWeather(db,true);
    const imported="rows" in action.data ? action.data.rows.length : undefined;
    return json({state:db.state(),imported});
  } catch (error) {return json({error:error instanceof InputError ? error.message : "Jarvis could not complete the connector operation."},error instanceof InputError?400:500);}
}
