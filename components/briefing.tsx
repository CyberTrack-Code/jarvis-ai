"use client";

import type { Briefing } from "../lib/briefing";
import { Button,Emblem,currency } from "./ui";

export function BriefingCard({brief,open,onOpen}:{brief:Briefing;open:boolean;onOpen:()=>void}) {
  return <section className="glass briefing-card" aria-label="Proactive Daily Briefing">
    <div className="briefing-lead"><Emblem icon={brief.period==="Morning"?"sun":"sparkle"}/><div>
      <h2>{brief.period} Briefing</h2><p>{brief.meeting} · {brief.overdue} overdue</p>
    </div></div>
    <Button icon={open?"minus":"plus"} className="compact tint" aria-expanded={open} onClick={onOpen}>{open?"Hide Briefing":"View Briefing"}</Button>
    {open && <BriefingDetails brief={brief}/>}
  </section>;
}

export function BriefingDetails({brief}:{brief:Briefing}) {
  return <dl className="briefing-details">
    <div><dt>Next today</dt><dd>{brief.meeting}</dd></div>
    <div><dt>Overdue</dt><dd>{brief.overdue} tasks</dd></div>
    <div><dt>Fitness gap</dt><dd>{brief.steps.toLocaleString("en-US")} steps to goal</dd></div>
    <div><dt>Budget pacing</dt><dd>{currency(brief.spend)} spent · {currency(brief.allowance)} paced</dd></div>
    <div><dt>Follow-ups</dt><dd>{brief.followUps.join(", ") || "None due"}</dd></div>
  </dl>;
}
