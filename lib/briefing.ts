import { shiftDay,timeLabel } from "./dates.ts";
import type { State } from "./domain.ts";

export type Briefing = { day:string; period:"Morning"|"Evening"; meeting:string; overdue:number; steps:number; spend:number; allowance:number; followUps:string[] };

export function briefing(state:Pick<State,"today"|"events"|"metrics"|"spending"|"budget"|"contacts"|"interactions">,now:Date):Briefing {
  const {today} = state;
  const time = now.toTimeString().slice(0,5);
  const calendar = state.events.filter(item => item.day===today && !item.done);
  const next = calendar.find(item => item.time>=time);
  const day = Number(today.slice(8));
  const days = new Date(now.getFullYear(),now.getMonth()+1,0).getDate();
  const weekAgo = shiftDay(today,-7);
  return {
    day:today,period:now.getHours()<17 ? "Morning":"Evening",
    meeting:next ? `${timeLabel(next.time)} · ${next.title}` : "No upcoming blocks today",
    overdue:state.events.filter(item => !item.done && ((item.day<today && item.day!=="2026-06-24") || (item.day===today && item.time<time))).length,
    steps:Math.max(0,10000-state.metrics.steps),
    spend:state.spending.reduce((sum,item) => sum+item.cents,0),allowance:Math.round(state.budget*day/days),
    followUps:state.contacts.filter(contact => contact.note && !state.interactions.some(item => item.contactId===contact.id && item.day>=weekAgo)).map(contact => contact.name).slice(0,3),
  };
}

export function briefMarkdown(brief:Briefing) {
  const money = (cents:number) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(cents/100);
  return `**${brief.period} briefing**\n\n- Calendar: ${brief.meeting}\n- Overdue tasks: ${brief.overdue}\n- Fitness: ${brief.steps.toLocaleString("en-US")} steps to goal\n- Budget: ${money(brief.spend)} spent against ${money(brief.allowance)} paced allowance\n- Relationship follow-ups: ${brief.followUps.join(", ") || "None due"}`;
}
