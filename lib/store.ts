import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { dayLabel, localDay, timeLabel } from "./dates.ts";
import { categories, type Event, type HudPayload, type Message, type PlanBlock, type State, type ToolReceipt } from "./domain.ts";
import { schema } from "./schema.ts";
import { schemaV2 } from "./schema-v2.ts";
import { seed } from "./seed.ts";
import { bridgeImport, hudSchema, type Mutation } from "./validation.ts";
import { answer, plannerModel } from "./planner.ts";
import { extractFacts } from "./memory/semantic.ts";
import { briefing } from "./briefing.ts";

export class InputError extends Error {}

type StoredMessage = Omit<Message, "plan"> & { plan: string | null };
function decodeMessage(row: StoredMessage): Message {
  return { ...row, plan: row.plan ? JSON.parse(row.plan) as PlanBlock[] : null };
}

function bound(value: string) {
  return value.replace(/\s+/g, " ").trim().slice(0,119).toWellFormed();
}

export class Store {
  private readonly db: DatabaseSync;
  private readonly clock: () => Date;

  constructor(file: string, clock = () => new Date()) {
    this.clock = clock;
    if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    try {
      this.db.exec("PRAGMA busy_timeout=4000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;");
      this.atomic(() => {
        const version = this.get<{ user_version: number }>("PRAGMA user_version")?.user_version;
        if (version === 0) {
          this.db.exec(schema);
          seed(this.db, localDay(this.clock()));
          this.db.exec("PRAGMA user_version=1");
        }
        if (version === 0 || version === 1) {
          this.db.exec(schemaV2);
          this.db.exec("PRAGMA user_version=2");
        } else if (version !== 2) {
          throw new Error("Unsupported Jarvis database version.");
        }
        if (!this.all<{name:string}>("PRAGMA table_info(agent_tools)").some(column=>column.name==="expires")) {
          this.db.exec("ALTER TABLE agent_tools ADD COLUMN expires INTEGER");
          this.db.exec("UPDATE agent_tools SET status='declined',receipt='Legacy proposal expired without a change' WHERE status='proposed'");
        }
        this.run("INSERT OR IGNORE INTO preferences(name,value) SELECT 'weatherLocal',value FROM preferences WHERE name='weather'");
        this.run("INSERT OR IGNORE INTO preferences(name,value) VALUES ('weatherCache','[]')");
      });
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  close() { this.db.close(); }

  private atomic<T>(run: () => T) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = run();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  private all<T>(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).all(...args).map(row => ({...row}) as T);
  }

  private get<T>(sql: string, ...args: SQLInputValue[]) {
    const row = this.db.prepare(sql).get(...args);
    return row ? {...row} as T : undefined;
  }

  private run(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).run(...args);
  }

  private change(sql: string, ...args: SQLInputValue[]) {
    if (!this.run(sql, ...args).changes) throw new InputError("That item is no longer available.");
  }

  private pref(name: string) {
    return this.get<{ value: string }>("SELECT value FROM preferences WHERE name=?", name)!.value;
  }

  private setPref(name: string, value: string) {
    this.change("UPDATE preferences SET value=? WHERE name=?", value, name);
  }

  now() { return this.clock(); }

  metrics(day:string) {
    return this.get<State["metrics"]>(`SELECT coalesce(sum(steps),0) steps,coalesce(sum(calories),0) calories,
      coalesce(sum(minutes),0) minutes,coalesce(sum(miles),0) miles FROM fitness_logs WHERE day=?`,day)!;
  }

  weather():State["weather"] { return JSON.parse(this.pref("weather")); }

  private monthTotals(day:string) {
    return this.all<{ category:string;cents:number }>(`SELECT category,-sum(cents) cents FROM transactions
      WHERE day>=? AND day<=? AND cents<0 AND kind='expense' GROUP BY category`,`${day.slice(0,7)}-01`,day);
  }

  overview() {
    const now=this.clock();
    const today=localDay(now);
    const events=this.all<Event>("SELECT id,day,time,title,icon,done FROM schedule_events WHERE done=0 AND day<=? ORDER BY day,time,id",today);
    const contacts=this.all<State["contacts"][number]>("SELECT * FROM contacts WHERE note<>'' ORDER BY id");
    const interactions=this.all<State["interactions"][number]>(`SELECT id,contact_id contactId,kind,text,day
      FROM contact_interactions WHERE day>=date(?,'-7 days')`,today);
    const spending=this.monthTotals(today).map(row=>({...row,percent:0}));
    return {hud:this.hud(),brief:briefing({today,events,contacts,interactions,spending,metrics:this.metrics(today),budget:Number(this.pref("budget"))},now)};
  }

  weatherSettings() {
    return { city:this.pref("weatherCity"),next:Number(this.pref("weatherNext")) };
  }

  private observedWeather() {
    return new Map<string,State["weather"]>(JSON.parse(this.pref("weatherCache")));
  }

  weatherCache(city:string,weather?:State["weather"]) {
    this.atomic(() => {
      if (weather) {
        const snapshots=this.observedWeather();
        const key=city.toLocaleLowerCase("en-US");
        snapshots.delete(key);
        snapshots.set(key,weather);
        this.setPref("weatherCache",JSON.stringify([...snapshots].slice(-12)));
      }
      if (city!==this.pref("weatherCity")) return;
      if (weather) this.setPref("weather",JSON.stringify(weather));
      this.setPref("weatherNext",String(Date.now()+(weather ? 600000 : 60000)));
    });
  }

  recentMessages() {
    const rows = this.all<StoredMessage & { run:string|null;status:string|null }>(`SELECT m.*,t.run,t.status FROM
      (SELECT * FROM chat_messages ORDER BY id DESC LIMIT 200) m LEFT JOIN agent_turns t ON t.assistant_id=m.id ORDER BY m.id`);
    return rows.map(({run,status,...row}) => ({...decodeMessage(row),...(run ? {tools:this.toolReceipts(run),status:status ?? undefined} : {})}));
  }

  startTurn(run:string,input?:string,regenerate?:number) {
    return this.atomic(() => {
      if (this.get("SELECT run FROM agent_turns WHERE run=?",run)) throw new InputError("This generation request was already used.");
      const previous = regenerate ? this.get<{user_id:number;text:string;run:string}>(`SELECT t.user_id,m.text,t.run FROM agent_turns t
        JOIN chat_messages m ON m.id=t.user_id WHERE t.assistant_id=? AND t.status<>'running'`,regenerate) : undefined;
      if (!input && !previous) throw new InputError("That reply cannot be regenerated.");
      const prompt = input ?? previous!.text;
      const user = previous?.user_id ?? Number(this.run("INSERT INTO chat_messages(role,text) VALUES ('user',?)",prompt).lastInsertRowid);
      const id = Number(this.run("INSERT INTO chat_messages(role,text) VALUES ('assistant','')").lastInsertRowid);
      this.run("INSERT INTO agent_turns VALUES (?,?,?,'running')",run,user,id);
      if (input) for (const fact of extractFacts(input)) {
        const older = this.get<{id:number;text:string}>("SELECT id,text FROM memory_entries WHERE semantic_key=? AND active=1",fact.key);
        if (older?.text===fact.text) continue;
        if (older) this.run("UPDATE memory_entries SET active=0,hud=0 WHERE id=?",older.id);
        this.run("INSERT INTO memory_entries(text,semantic_key,confidence,tags,updated,supersedes) VALUES (?,?,?,?,?,?)",
          fact.text,fact.key,fact.confidence,JSON.stringify(fact.tags),localDay(this.clock()),older?.id ?? null);
      }
      return {id,user,prompt,previous:previous ? this.toolReceipts(previous.run) : []};
    });
  }

  finishTurn(run:string,body:string,status:"finished"|"stopped"|"error",plan?:PlanBlock[],day?:string) {
    this.atomic(() => {
      const changed = this.run("UPDATE agent_turns SET status=? WHERE run=? AND status='running'",status,run);
      if (changed.changes) this.run("UPDATE chat_messages SET text=?,plan=?,day=? WHERE id=(SELECT assistant_id FROM agent_turns WHERE run=?)",
        body,plan ? JSON.stringify(plan) : null,day ?? null,run);
    });
  }

  toolReceipts(run:string) {
    const now=this.clock().getTime();
    return this.all<ToolReceipt>(`SELECT id,name,expires,
      CASE WHEN status='proposed' AND expires<=? THEN 'Proposal expired without a change' ELSE receipt END receipt,
      CASE WHEN status='proposed' AND expires<=? THEN 'declined' ELSE status END status
      FROM agent_tools WHERE run=? ORDER BY ordinal`,now,now,run);
  }

  toolProposal(id:number) {
    return this.get<{name:string;args:string;running:number;expires:number}>(`SELECT a.name,a.args,a.expires,(t.status='running') running FROM agent_tools a
      JOIN agent_turns t ON t.run=a.run WHERE a.id=? AND a.status='proposed'`,id);
  }

  recordTool(run:string,ordinal:number,name:string,args:unknown,receipt:string,status:ToolReceipt["status"],change?:Mutation) {
    return this.atomic(() => {
      const saved = this.get<ToolReceipt>("SELECT id,name,receipt,status,expires FROM agent_tools WHERE run=? AND ordinal=?",run,ordinal);
      if (saved) return saved;
      if (!this.get("SELECT run FROM agent_turns WHERE run=? AND status='running'",run)) throw new InputError("The tool turn has ended.");
      if (change) this.apply(change);
      const expires=status==="proposed" ? this.clock().getTime()+600000 : null;
      const id = Number(this.run("INSERT INTO agent_tools(run,ordinal,name,args,receipt,status,expires) VALUES (?,?,?,?,?,?,?)",
        run,ordinal,name,JSON.stringify(args),receipt,status,expires).lastInsertRowid);
      return {id,name,receipt,status,expires};
    });
  }

  decideTool(id:number,approve:boolean,receipt:string,change?:Mutation) {
    this.atomic(() => {
      this.change(`UPDATE agent_tools SET status=?,receipt=? WHERE id=? AND status='proposed'
        AND expires>? AND EXISTS(SELECT 1 FROM agent_turns WHERE run=agent_tools.run AND status<>'running')`,
        approve ? "done" : "declined",receipt,id,this.clock().getTime());
      if (approve && change) this.apply(change);
    });
  }

  state(): State {
    const today = localDay(this.clock());
    const month = today.slice(0,7);
    const metrics = this.metrics(today);
    const transactions = this.all<State["transactions"][number]>("SELECT * FROM transactions WHERE kind<>'opening' ORDER BY day DESC,id DESC");
    const balance = this.get<{ total: number }>("SELECT coalesce(sum(cents),0) total FROM transactions WHERE day<=?",today)!.total;
    const balanceHistory = this.all<{ total: number }>(`SELECT total FROM (
      SELECT id,day,sum(cents) OVER (ORDER BY day,id ROWS UNBOUNDED PRECEDING) total
      FROM transactions WHERE day<=? ORDER BY day DESC,id DESC LIMIT 14
    ) ORDER BY day,id`,today).map(row => row.total);
    const baseline = this.pref("balanceBaselineMonth") === month ? Number(this.pref("balanceBaseline")) :
      this.get<{ total: number }>("SELECT coalesce(sum(cents),0) total FROM transactions WHERE day<?",`${month}-01`)!.total;
    const totals = this.monthTotals(today);
    const sum = totals.reduce((total,item) => total + item.cents,0);
    const state:Omit<State,"briefing"> = {
      today, metrics, transactions, balance, balanceHistory,
      monthChange: baseline ? Math.round(1000 * (balance - baseline) / Math.abs(baseline)) / 10 : 0,
      spending: categories.map(category => {
        const cents = totals.find(item => item.category === category)?.cents ?? 0;
        return { category,cents,percent:sum ? cents * 100 / sum : 0 };
      }),
      budget: Number(this.pref("budget")),
      events: this.all("SELECT id,day,time,title,icon,done FROM schedule_events ORDER BY day,time,id"),
      memories: this.all<{id:number;text:string;hud:number;confidence:number;tags:string}>("SELECT id,text,hud,confidence,tags FROM memory_entries WHERE active=1 ORDER BY id DESC").map(row => ({...row,tags:JSON.parse(row.tags)})),
      messages: this.recentMessages(),
      workouts: this.all("SELECT * FROM fitness_logs WHERE kind<>'baseline' ORDER BY day DESC,time DESC,id DESC"),
      projects: this.all("SELECT * FROM projects ORDER BY id"),
      goals: this.all("SELECT * FROM goals ORDER BY id"),
      milestones: this.all("SELECT id,goal_id goalId,title,current,target,icon FROM milestones ORDER BY id"),
      contacts: this.all("SELECT * FROM contacts ORDER BY id"),
      interactions: this.all("SELECT id,contact_id contactId,kind,text,day FROM contact_interactions ORDER BY id DESC"),
      devices: this.all("SELECT * FROM smart_home_devices"),
      notifications: this.all("SELECT * FROM notifications ORDER BY id DESC"),
      weather: this.weather(),
      bridges: this.all("SELECT * FROM bridge_receipts ORDER BY rowid"),
      hud: this.hud(),
      planner: plannerModel() || "Deterministic",
      agentProvider:this.pref("agentProvider"),
      weatherCity:this.pref("weatherCity"),
    };
    return {...state,briefing:briefing(state,this.clock())};
  }

  hud(): HudPayload {
    const now = this.clock();
    const today = localDay(now);
    const time = now.toTimeString().slice(0,5);
    const event = this.get<Event>(`SELECT * FROM schedule_events WHERE done=0 AND (day>? OR (day=? AND time>=?)) ORDER BY day,time,id LIMIT 1`,today,today,time);
    const memory = this.get<{ text: string }>("SELECT text FROM memory_entries WHERE hud=1 AND active=1 ORDER BY id DESC LIMIT 1");
    const notice = this.get<{ text: string }>("SELECT text FROM notifications WHERE important=1 AND read=0 ORDER BY id DESC LIMIT 1");
    const pushed = this.get<{ detail:string;urgent:number }>("SELECT detail,urgent FROM hud_cards WHERE published>=? ORDER BY id DESC LIMIT 1",
      new Date(now.getTime()-3600000).toISOString());
    const risks = this.all<{ id: string }>("SELECT id FROM smart_home_devices WHERE id IN ('door','garage','security') AND value=0").map(({id}) => id);
    const home = [risks.includes("door") && "Front door unlocked",risks.includes("garage") && "Garage open",risks.includes("security") && "Security disarmed"].filter(Boolean).join(" · ");
    const when = event && (event.day === today ? "Today" : dayLabel(event.day,{month:"short",day:"numeric"}));
    const payload: HudPayload = { version:1,cards:[
      { kind:"event",label:"Next Event",detail:event ? bound(`${when} · ${timeLabel(event.time)} · ${event.title}`) : "Your calendar is clear.",urgent:false },
      { kind:"memory",label:"Jarvis Memory Recall",detail:memory ? bound(memory.text) : "No memories shared.",urgent:false },
      { kind:"home",label:"Smart Home Alert",detail:home || "Everything Is Good!",urgent:!!home },
      { kind:"notice",label:pushed ? "Jarvis HUD Update" : "Urgent Notification",detail:pushed?.detail ?? (notice ? bound(notice.text) : "You’re all caught up."),urgent:pushed ? !!pushed.urgent : !!notice },
    ] };
    hudSchema.parse(payload);
    return payload;
  }

  projectAssets(id: number) {
    return {
      timeline:this.all<{ id:number; day:string; progress:number }>("SELECT id,day,progress FROM project_updates WHERE project_id=? ORDER BY id DESC",id),
      files:this.all<{ id:number; name:string; size:number }>("SELECT id,name,length(bytes) size FROM project_files WHERE project_id=? ORDER BY id DESC",id),
    };
  }

  projectFile(id: number) {
    return this.get<{ name:string; bytes:Uint8Array }>("SELECT name,bytes FROM project_files WHERE id=?",id);
  }

  private saveWorkout(workout: Extract<Mutation,{ type:"workout" }>["workout"]) {
    const {day,time,title,kind,minutes,steps,calories,miles} = workout;
    this.run("INSERT INTO fitness_logs(day,time,title,kind,minutes,steps,calories,miles) VALUES (?,?,?,?,?,?,?,?)",day,time,title,kind,minutes,steps,calories,miles);
  }

  private saveTransaction(transaction: Extract<Mutation,{ type:"transaction" }>["transaction"]) {
    const {day,title,category,cents,kind} = transaction;
    this.run("INSERT INTO transactions(day,title,category,cents,kind) VALUES (?,?,?,?,?)",day,title,category,category === "Income" ? cents : -cents,kind);
  }

  async mutate(entry: Mutation) {
    const today = localDay(this.clock());
    if (entry.type === "chat") {
      const existing = this.state();
      const reply = await answer(entry.text,today,existing.events,existing.memories,existing.weather);
      this.atomic(() => {
        if (reply.memory) this.run("INSERT INTO memory_entries(text) VALUES (?)",reply.memory);
        this.run("INSERT INTO chat_messages(role,text) VALUES ('user',?)",entry.text);
        this.run("INSERT INTO chat_messages(role,text,plan,day) VALUES ('assistant',?,?,?)",
          reply.text,reply.plan ? JSON.stringify(reply.plan) : null,reply.day ?? null);
      });
      return;
    }
    this.atomic(() => this.apply(entry));
  }

  private apply(entry:Mutation) {
    const today = localDay(this.clock());
      switch (entry.type) {
        case "addPlan": {
          const row = this.get<StoredMessage>("SELECT * FROM chat_messages WHERE id=? AND role='assistant' AND plan IS NOT NULL",entry.id);
          if (!row) throw new InputError("That plan is no longer available.");
          if (row.added) break;
          const message = decodeMessage(row);
          for (const block of message.plan!) {
            this.run(`INSERT INTO schedule_events(day,time,title,icon,source)
              SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM schedule_events WHERE day=? AND time=? AND title=?)`,
              message.day,block.time,block.title,block.icon,message.id,message.day,block.time,block.title);
          }
          this.change("UPDATE chat_messages SET added=1 WHERE id=?",entry.id);
          break;
        }
        case "shareMemory": this.change("UPDATE memory_entries SET hud=? WHERE id=?",Number(entry.value),entry.id); break;
        case "addEvent": this.run("INSERT INTO schedule_events(day,time,title,icon) VALUES (?,?,?,'calendar')",entry.day,entry.time,entry.title); break;
        case "completeEvent": this.change("UPDATE schedule_events SET done=? WHERE id=?",Number(entry.value),entry.id); break;
        case "deleteEvent": this.change("DELETE FROM schedule_events WHERE id=?",entry.id); break;
        case "workout": this.saveWorkout(entry.workout); break;
        case "transaction": this.saveTransaction(entry.transaction); break;
        case "budget": this.setPref("budget",String(entry.cents)); break;
        case "newProgress": {
          const id = this.run(`INSERT INTO ${entry.kind}(title,progress,icon,note,updated) VALUES (?,?,?,?,?)`,
            entry.title,entry.progress,entry.kind === "projects" ? "rocket" : "target",entry.note,today).lastInsertRowid;
          if (entry.kind === "projects") this.run("INSERT INTO project_updates(project_id,day,progress) VALUES (?,?,?)",id,today,entry.progress);
          break;
        }
        case "progress": {
          const row = this.get<{progress:number}>(`SELECT progress FROM ${entry.kind} WHERE id=?`,entry.id);
          if (!row) throw new InputError("That item is no longer available.");
          if (row.progress === entry.value) break;
          this.change(`UPDATE ${entry.kind} SET progress=?,updated=? WHERE id=?`,entry.value,today,entry.id);
          if (entry.kind === "projects") this.run("INSERT INTO project_updates(project_id,day,progress) VALUES (?,?,?)",entry.id,today,entry.value);
          break;
        }
        case "milestone": this.change("UPDATE milestones SET current=? WHERE id=? AND target>=?",entry.value,entry.id,entry.value); break;
        case "projectFile": {
          const bytes = Buffer.from(entry.base64,"base64");
          if (bytes.length > 256000 || bytes.toString("base64") !== entry.base64) throw new InputError("Choose a file up to 256 KB.");
          this.change("INSERT INTO project_files(project_id,name,mime,bytes) SELECT id,?,?,? FROM projects WHERE id=?",entry.name,entry.mime,bytes,entry.id);
          break;
        }
        case "contact":
          this.run("INSERT INTO contacts(name,category,status,recent,note) VALUES (?,?,?,'Now',?)",entry.name,entry.category,entry.status,entry.note);
          break;
        case "contactStatus": this.change("UPDATE contacts SET status=?,recent='Now' WHERE id=?",entry.status,entry.id); break;
        case "interaction":
          this.change("UPDATE contacts SET recent='Now' WHERE id=?",entry.id);
          this.run("INSERT INTO contact_interactions(contact_id,kind,text,day) VALUES (?,?,?,?)",entry.id,entry.kind,entry.text,today);
          break;
        case "device": this.change("UPDATE smart_home_devices SET value=? WHERE id=?",entry.value,entry.id); break;
        case "notification": {
          const sql = { read:"UPDATE notifications SET read=1 WHERE id=?",dismiss:"DELETE FROM notifications WHERE id=?",
            importance:"UPDATE notifications SET important=1-important WHERE id=?" };
          this.change(sql[entry.decision],entry.id);
          break;
        }
        case "clearNotifications": this.run("DELETE FROM notifications"); break;
        case "weather": {
          const snapshot=JSON.stringify({ degrees:entry.degrees,condition:entry.condition,observed:today });
          this.setPref("weatherLocal",snapshot);
          this.setPref("weather",snapshot);
          break;
        }
        case "weatherCity": {
          const cached=this.observedWeather().get(entry.city.toLocaleLowerCase("en-US"));
          this.setPref("weatherCity",entry.city);this.setPref("weatherNext","0");
          this.setPref("weather",cached ? JSON.stringify(cached) : this.pref("weatherLocal"));
          break;
        }
        case "agentProvider": this.setPref("agentProvider",entry.provider);break;
        case "saveMemory": this.run("INSERT INTO memory_entries(text,updated) VALUES (?,?)",entry.text,today);break;
        case "pushHud": this.run("INSERT INTO hud_cards(detail,urgent,published) VALUES (?,?,?)",bound(entry.detail),Number(entry.urgent),this.clock().toISOString());break;
        case "bankImport": this.importBank(entry.fingerprint,entry.rows);break;
        case "calendarImport": this.importCalendar(entry.rows);break;
        case "import": {
          const result = bridgeImport.safeParse({ provider:entry.provider,data:entry.data });
          if (!result.success) throw new InputError("The export does not match this bridge’s format.");
          const { data,provider } = result.data;
          const fingerprint = createHash("sha256").update(JSON.stringify(result.data)).digest("hex");
          if (!this.run("INSERT OR IGNORE INTO bridge_imports VALUES (?)",fingerprint).changes) throw new InputError("This export was already imported.");
          let records: number;
          if ("workouts" in data) {
            data.workouts.forEach(row => this.saveWorkout(row));
            records = data.workouts.length;
          } else if ("transactions" in data) {
            data.transactions.forEach(row => this.saveTransaction(row));
            records = data.transactions.length;
          } else {
            data.memories.forEach(row => this.run("INSERT INTO memory_entries(text) VALUES (?)",row));
            records = data.memories.length;
          }
          this.change("UPDATE bridge_receipts SET records=records+?,imported=? WHERE name=?",records,today,provider);
          break;
        }
      }
  }

  private importBank(fingerprint:string,rows:Extract<Mutation,{type:"bankImport"}>["rows"]) {
    if (!this.run("INSERT OR IGNORE INTO bridge_imports VALUES (?)",fingerprint).changes) throw new InputError("This statement was already imported.");
    rows.forEach(row => this.saveTransaction(row));
  }

  private importCalendar(rows:Extract<Mutation,{type:"calendarImport"}>["rows"]) {
    for (const row of rows) this.run(`INSERT INTO schedule_events(day,time,title,icon)
      SELECT ?,?,?,'calendar' WHERE NOT EXISTS(SELECT 1 FROM schedule_events WHERE day=? AND time=? AND title=?)`,
      row.day,row.time,row.title,row.day,row.time,row.title);
  }
}

let workstation: Store | undefined;
export function store() {
  workstation ??= new Store(process.env.JARVIS_DB_PATH || resolve(".runtime","jarvis.db"));
  return workstation;
}
