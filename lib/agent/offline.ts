import { shiftDay } from "../dates.ts";
import { planTemplate,type State } from "../domain.ts";
import type { Call,ToolName } from "./tools.ts";

const call = (name:ToolName,args:unknown) => ({name,args});
function dateFor(input:string,today:string) {
  return /\b\d{4}-\d{2}-\d{2}\b/.exec(input)?.[0] ?? (/\btomorrow\b/i.test(input) ? shiftDay(today,1) : /\byesterday\b/i.test(input) ? shiftDay(today,-1) : today);
}
function toTime(value:string,minute:string|undefined,period:string|undefined) {
  const hour = Number(value);
  if ((period && (hour<1 || hour>12)) || (!period && hour>23) || (minute && Number(minute)>59)) return;
  const h = period ? hour%12+(period.toLowerCase()==="pm" ? 12 : 0) : hour;
  return `${String(h).padStart(2,"0")}:${minute ?? "00"}`;
}
const unquote = (str:string) => str.trim().replace(/^["“']|["”']$/g,"");
const deviceCommands:Record<string,[string,number]> = {
  "turn on the lights":["lights",1],"turn off the lights":["lights",0],"lights on":["lights",1],"lights off":["lights",0],
  "arm security":["security",1],"disarm security":["security",0],"lock the front door":["door",1],
  "unlock the front door":["door",0],"open the garage":["garage",0],"close the garage":["garage",1],
  "play music":["music",1],"pause music":["music",0],
};

export function offlineCall(input:string,today:string):Call | undefined {
  const body = input.trim().replace(/^(?:(?:could|would|can|will) you\s+)?(?:please\s+)?/i,"");
  const remember = /^(?:\/remember|remember(?: that)?)\s+(.+)$/is.exec(body);
  if (remember) return call("save_memory",{text:remember[1]});
  const command = body.replace(/[.!?]+$/,"");
  const day = dateFor(command,today);
  let m:RegExpExecArray|null;
  if ((m = /^(?:recall|search (?:my )?memories(?: for)?)\b\s*(.*)$/i.exec(command))) return call("search_memories",{query:m[1]});
  if (/what (?:do you remember|did i tell you)/i.test(command)) return call("search_memories",{query:command.replace(/^what (?:do you remember|did i tell you)(?: about)?\s*/i,"")});
  if ((m = /^(?:schedule|add(?: a)?(?: task| event)?|create(?: a)?(?: task| event)?)\s+(.+?)\s+at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s+(?:on\s+)?(?:today|tomorrow|\d{4}-\d{2}-\d{2}))?$/i.exec(command))) {
    const time = toTime(m[2],m[3],m[4]);
    if (time) return call("create_schedule_event",{title:unquote(m[1].replace(/\s+(?:today|tomorrow)$/i,"")),day,time});
  }
  if ((m = /^(complete|reopen|mark done)\s+(.+?)(?:\s+(today|tomorrow|\d{4}-\d{2}-\d{2}))?$/i.exec(command))) return call("complete_task",{title:unquote(m[2]),day,done:m[1].toLowerCase()!=="reopen"});
  if (/^(?:show |list |check )?(?:my )?(?:schedule|calendar)(?:\b|$)|what.*(?:schedule|calendar)/i.test(command)) return call("list_schedule_events",{day});
  if ((m = /^(?:\/log |log )?(?:workout\s+)?(.+?)(?:\s+for|\s+-)?\s+(\d+)\s*(?:min(?:utes?)?)(?:\s+([\d,]+)\s*steps)?(?:\s+(\d+)\s*cal(?:ories)?)?(?:\s+([\d.]+)\s*(?:mi|miles))?(?:\s+(?:today|yesterday|\d{4}-\d{2}-\d{2}))?$/i.exec(command))
    && /^(?:\/log |log )|\b(?:walk|run|yoga|workout|strength)\b/i.test(command)) {
    const kind = /\brun\b/i.test(m[1]) ? "Run" : /\byoga\b/i.test(m[1]) ? "Yoga" : /\bwalk\b/i.test(m[1]) ? "Walk" : /strength/i.test(m[1]) ? "Strength" : "Other";
    return call("log_workout",{title:unquote(m[1]),day,time:"12:00",kind,minutes:Number(m[2]),steps:Number(m[3]?.replace(/,/g,"") ?? 0),calories:Number(m[4] ?? 0),miles:Number(m[5] ?? 0)});
  }
  if (/^(?:show (?:my )?)?(?:(?:fitness|activity)(?: summary)?|(?:my )?steps|how many steps)/i.test(command)) return call("get_fitness_summary",{});
  if ((m = /^(?:\/log |log |record )\$?(\d+(?:\.\d{1,2})?)\s+(.+?)(?:\s+(?:under|in|as)\s+(Needs|Wants|Savings|Investments|Income))?(?:\s+(?:today|yesterday|\d{4}-\d{2}-\d{2}))?$/i.exec(command))) {
    const raw = m[3] ?? "Wants";
    const category = raw[0].toUpperCase()+raw.slice(1).toLowerCase();
    return call("log_transaction",{title:unquote(m[2]),day,cents:Math.round(Number(m[1])*100),category,kind:category==="Income"?"income":"expense"});
  }
  if (/^(?:show (?:my )?)?(?:money(?: summary)?|(?:my )?balance|cashflow|how much have i spent)$/i.test(command)) return call("get_money_summary",{});
  if ((m = /^(?:set|update|move)\s+(?:project\s+)?(.+?)\s+to\s+(\d+)%$/i.exec(command)) && !/^\w+\s+goal\s/i.test(command)) return call("update_project_progress",{title:unquote(m[1]),progress:Number(m[2])});
  if ((m = /^(?:set|update)\s+goal\s+(.+?)\s+to\s+(\d+)%$/i.exec(command))) return call("update_workspace",{view:"goal",title:unquote(m[1]),progress:Number(m[2])});
  if ((m = /^(?:set|update)\s+milestone\s+(.+?)\s+to\s+(\d+)(?:\s*\/\s*\d+)?$/i.exec(command))) return call("update_goal_milestone",{title:unquote(m[1]),current:Number(m[2])});
  if ((m = /^(?:set )?(?:the )?thermostat\s+(?:to\s+)?(\d{2})(?:\s*°?\s*f)?$/i.exec(command))) return call("control_smart_home_device",{id:"thermostat",value:Number(m[1])});
  const phrase = command.toLowerCase().replace(/^please /,"");
  const device = Object.hasOwn(deviceCommands,phrase) ? deviceCommands[phrase] : undefined;
  if (device) return call("control_smart_home_device",{id:device[0],value:device[1]});
  if ((m = /^(?:note|log interaction|draft message)\s+(?:for |to |with )?(.+?):\s*(.+)$/is.exec(command))) return call("log_relationship_interaction",{contact:unquote(m[1]),kind:/^draft/i.test(command)?"Message draft":"Note",text:m[2]});
  if ((m = /^(?:\/hud|push to (?:the )?hud)\s+(.+)$/is.exec(command))) return call("push_hud_card",{detail:m[1],urgent:false});
  if ((m = /^mark notification\s+(.+?)\s+read$/i.exec(command))) return call("update_workspace",{view:"notification",title:unquote(m[1])});
  if ((m = /^set (?:the )?(?:monthly )?budget to\s+\$?(\d+(?:\.\d{1,2})?)$/i.exec(command))) return call("update_workspace",{view:"budget",cents:Math.round(Number(m[1])*100)});
  if ((m = /^set (?:local )?weather to (-?\d{1,3})(?:\s*°?\s*f)?\s+(sunny|partly cloudy|cloudy|rain|snow)$/i.exec(command))) {
    return call("update_workspace",{view:"weather",degrees:Number(m[1]),condition:m[2][0].toUpperCase()+m[2].slice(1).toLowerCase()});
  }
  if ((m = /^(?:show |list |check )?(?:my )?(projects|goals|relationships|contacts|smart home|devices|weather|notifications|hud|connectors)$/i.exec(command))) {
    const raw = m[1].toLowerCase();
    return call("read_workspace",{view:raw==="relationships"?"contacts":raw==="smart home"?"devices":raw});
  }
}

export function planned(input:string,state:State) {
  if (!/^\/plan(?:\s|$)|\bplan\b.*\b(?:day|today|tomorrow)\b/i.test(input)) return;
  const day = dateFor(input,state.today);
  const plan = planTemplate.map(([time,title,icon]) => ({time,title,icon})).filter(block => !state.events.some(event => event.day===day && event.time===block.time));
  return { day,plan,text:plan.length ? day===shiftDay(state.today,1) ? "Here’s your plan for tomorrow" : "Here’s your plan" : "Those time slots are already booked." };
}
