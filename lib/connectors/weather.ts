import { z } from "zod";
import type { Store } from "../store.ts";

const location=z.object({results:z.array(z.object({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),name:z.string().max(120).regex(/^[\p{L}\p{M}\p{N} ,.'’()\-]+$/u)})).min(1)});
const forecast=z.object({current:z.object({temperature_2m:z.number().min(-100).max(150),weather_code:z.number().int(),time:z.string().max(32)})});
const pending=new Map<string,Promise<void>>();

export async function liveWeather(db:Store,force=false) {
  const {city,next}=db.weatherSettings();
  if (!city || (!force && next>Date.now())) return;
  const key=city.toLocaleLowerCase("en-US");
  if (pending.has(key)) return pending.get(key);
  const operation=(async ()=>{
    try {
      const places=new URL("https://geocoding-api.open-meteo.com/v1/search");
      places.search=new URLSearchParams({name:city,count:"1",language:"en",format:"json"}).toString();
      const options={redirect:"error" as const,signal:AbortSignal.timeout(6000)};
      const geo=await fetch(places,options);
      if (!geo.ok) throw new Error();
      const {latitude,longitude,name}=location.parse(await geo.json()).results[0];
      const url=new URL("https://api.open-meteo.com/v1/forecast");
      url.search=new URLSearchParams({latitude:String(latitude),longitude:String(longitude),
        current:"temperature_2m,weather_code",temperature_unit:"fahrenheit",timezone:"auto"}).toString();
      const response=await fetch(url,options);
      if (!response.ok) throw new Error();
      const {current}=forecast.parse(await response.json());
      const code=current.weather_code;
      const condition=code===0?"Sunny":code===1||code===2?"Partly cloudy":code<=48?"Cloudy":((code>=71&&code<=77)||code===85||code===86)?"Snow":"Rain";
      db.weatherCache(city,{degrees:Math.round(current.temperature_2m),condition,observed:`${name} · ${current.time.replace("T"," ")}`});
    } catch {db.weatherCache(city);}
  })();
  pending.set(key,operation);
  try {await operation;} finally {pending.delete(key);}
}
