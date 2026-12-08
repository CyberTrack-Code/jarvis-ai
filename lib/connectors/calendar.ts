import ICAL from "ical.js";
import { isDay,localDay } from "../dates.ts";
import type { Event } from "../domain.ts";
import { InputError } from "../store.ts";

function localTime(value:ICAL.Time,zone?:string) {
  if (value.isDate) return {day:value.toString().slice(0,10),time:"00:00"};
  let date:Date;
  if (zone && value.zone.tzid==="floating") {
    const format=new Intl.DateTimeFormat("en-US",{timeZone:zone,year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric",second:"numeric",hourCycle:"h23"});
    const target=Date.UTC(value.year,value.month-1,value.day,value.hour,value.minute,value.second);
    let guess=target;
    for (let pass=0;pass<3;pass++) {
      const parts=Object.fromEntries(format.formatToParts(guess).map(part=>[part.type,Number(part.value)]));
      guess+=target-Date.UTC(parts.year,parts.month-1,parts.day,parts.hour,parts.minute,parts.second);
    }
    date=new Date(guess);
  } else date=value.toJSDate();
  return {day:localDay(date),time:date.toTimeString().slice(0,5)};
}

export function calendarImport(raw:string) {
  try {
    const rules=raw.replace(/\r?\n[ \t]/g,"").match(/^RRULE[^:\r\n]*:[^\r\n]+/gmi) ?? [];
    for (const rule of rules) {
      if (/FREQ=(?:SECONDLY|MINUTELY|HOURLY)\b/i.test(rule) || !/(?:;|:)(?:COUNT|UNTIL)=/i.test(rule)) {
        throw new InputError("Recurring events need a finite COUNT or UNTIL and a daily or longer interval.");
      }
    }
    const calendar=new ICAL.Component(ICAL.parse(raw));
    if (calendar.name!=="vcalendar") throw new InputError("Choose a valid iCalendar file.");
    const rows: {day:string;time:string;title:string}[]=[];
    for (const component of calendar.getAllSubcomponents("vevent")) {
      if (component.getFirstPropertyValue("status")==="CANCELLED") continue;
      const event=new ICAL.Event(component);
      const title=event.summary?.replace(/\s+/g," ").trim();
      const start=event.startDate;
      if (!title || title.length>100 || !start) throw new InputError("Each event needs a summary of up to 100 characters and a start time.");
      const zone=component.getFirstProperty("dtstart")?.getParameter("tzid");
      const timezone=typeof zone==="string" ? zone : undefined;
      const iterator=event.isRecurring() ? event.iterator(start) : undefined;
      for (let count=0;count<(iterator ? 64 : 1);count++) {
        const date=iterator ? iterator.next() : start;
        if (!date) break;
        const local=localTime(date,timezone);
        if (rows.length>=500 || !isDay(local.day)) throw new InputError("The calendar exceeds the supported event count or date range.");
        rows.push({...local,title});
      }
      if (iterator?.next()) throw new InputError("An event has more than 64 occurrences.");
    }
    if (!rows.length) throw new InputError("No active events were found in this calendar.");
    return {type:"calendarImport" as const,rows};
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError("This calendar contains an unsupported date, timezone or iCalendar record.");
  }
}

export function calendarExport(events:Event[],now:Date) {
  const calendar=new ICAL.Component("vcalendar");
  calendar.addPropertyWithValue("version","2.0");
  calendar.addPropertyWithValue("prodid","-//Jarvis AI//Calendar v2//EN");
  for (const row of events) {
    const event=new ICAL.Component("vevent");
    event.addPropertyWithValue("uid",`${row.id}@jarvis.local`);
    event.addPropertyWithValue("dtstamp",ICAL.Time.fromJSDate(now,true));
    event.addPropertyWithValue("dtstart",ICAL.Time.fromDateTimeString(`${row.day}T${row.time}:00`));
    event.addPropertyWithValue("summary",row.title);
    calendar.addSubcomponent(event);
  }
  return calendar.toString()+"\r\n";
}
