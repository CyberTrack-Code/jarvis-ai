import { z } from "zod";
import { bridges, categories, contactGroups, statuses, weatherConditions } from "./domain.ts";

export const text = (max: number) => z.string().trim().min(1).max(max).refine(
  value => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value),
  "Unsupported control character",
);
const day = z.iso.date().refine(value => value >= "1900-01-01" && value <= "2199-12-31");
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const int = (min: number, max: number) => z.number().int().min(min).max(max);
const id = int(1, Number.MAX_SAFE_INTEGER);
const percent = int(0,100);
const work = z.strictObject({
  title: text(100), kind: z.enum(["Run","Strength","Yoga","Walk","Other","Imported"]),
  day, time, minutes: int(0,1440), steps: int(0,100000), calories: int(0,10000), miles: z.number().min(0).max(200),
});
const ledger = z.strictObject({
  title: text(100), day, category: z.enum([...categories,"Income"]),
  cents: int(1,1000000000), kind: z.enum(["income","expense","deposit","transfer"]),
}).refine(row => (row.category === "Income") === ["income","deposit"].includes(row.kind));
export const planBlock = z.strictObject({ title: text(90), time, icon: z.enum(["dumbbell","laptop","utensils","code","phone","calendar"]) });
const hudCard = <Kind extends string>(kind: Kind) => z.strictObject({
  kind: z.literal(kind), label: text(32), detail: text(120), urgent: z.boolean(),
});
export const hudSchema = z.strictObject({
  version: z.literal(1), cards:z.tuple([hudCard("event"),hudCard("memory"),hudCard("home"),hudCard("notice")]),
});

const workoutImport = z.strictObject({ workouts: z.array(work).min(1).max(100) });
const cashImport = z.strictObject({ transactions: z.array(ledger).min(1).max(100) });
const studyImport = z.strictObject({ memories: z.array(text(360)).min(1).max(100) });
export const bridgeImport = z.discriminatedUnion("provider", [
  z.strictObject({ provider: z.enum(["Oura","Health","Fitness","Cal AI"]), data: workoutImport }),
  z.strictObject({ provider: z.literal("Quizlet"), data: studyImport }),
  z.strictObject({ provider: z.literal("Cash App"), data: cashImport }),
]);

const progressKind = z.enum(["projects","goals"]);
const action = <Name extends string, Values extends z.ZodRawShape>(type: Name, values: Values) =>
  z.strictObject({ type: z.literal(type), ...values });

export const mutation = z.discriminatedUnion("type", [
  action("chat",{ text: text(1000) }),
  action("addPlan",{ id }),
  action("shareMemory",{ id, value: z.boolean() }),
  action("addEvent",{ day,time,title:text(100) }),
  action("completeEvent",{ id,value:z.boolean() }),
  action("deleteEvent",{ id }),
  action("workout",{ workout:work }),
  action("transaction",{ transaction:ledger }),
  action("budget",{ cents:int(1,1000000000) }),
  action("newProgress",{ kind:progressKind,title:text(100),progress:percent,note:z.union([text(360),z.literal("")]) }),
  action("progress",{ kind:progressKind,id,value:percent }),
  action("milestone",{ id,value:int(0,1000) }),
  action("projectFile",{ id,name:text(120),mime:z.string().max(100).regex(/^[\w.+-]+\/[\w.+-]+$/),base64:z.string().min(4).max(360000).regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/) }),
  action("contact",{ name:text(80),category:z.enum(contactGroups),status:z.enum(statuses),note:z.union([text(360),z.literal("")]) }),
  action("contactStatus",{ id,status:z.enum(statuses) }),
  action("interaction",{ id,kind:z.enum(["Note","Message draft","Video call"]),text:text(360) }),
  action("device",{ id:z.enum(["lights","thermostat","security","music","door","garage"]),value:int(0,90) }).refine(
    entry => entry.id === "thermostat" ? entry.value >= 50 : entry.value <= 1,
  ),
  action("notification",{ id,decision:z.enum(["read","dismiss","importance"]) }),
  action("clearNotifications",{}),
  action("weather",{ degrees:int(-100,150),condition:z.enum(weatherConditions) }),
  action("weatherCity",{city:z.union([text(100),z.literal("")])}),
  action("agentProvider",{provider:z.enum(["auto","offline","ollama","openrouter"])}),
  action("saveMemory",{text:text(360)}),
  action("pushHud",{detail:text(110),urgent:z.boolean()}),
  action("bankImport",{fingerprint:z.string().regex(/^bank:[a-f0-9]{64}$/),rows:z.array(ledger).min(1).max(2000)}),
  action("calendarImport",{rows:z.array(z.strictObject({day,time,title:text(100)})).min(1).max(500)}),
  action("import",{ provider:z.enum(bridges),data:z.unknown() }),
]);

export type Mutation = z.infer<typeof mutation>;
