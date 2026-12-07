import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { dayLabel, localDay, timeLabel } from "./dates.ts";
import { categories, type Event, type HudPayload, type Message, type PlanBlock, type State } from "./domain.ts";
import { schema } from "./schema.ts";
import { seed } from "./seed.ts";
import { bridgeImport, hudSchema, type Mutation } from "./validation.ts";
import { answer, plannerModel } from "./planner.ts";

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
        } else if (version !== 1) {
          throw new Error("Unsupported Jarvis database version.");
        }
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

  state(): State {
    const today = localDay(this.clock());
    const month = today.slice(0,7);
    const metrics = this.get<State["metrics"]>(`SELECT coalesce(sum(steps),0) steps, coalesce(sum(calories),0) calories,
      coalesce(sum(minutes),0) minutes, coalesce(sum(miles),0) miles FROM fitness_logs WHERE day=?`,today)!;
    const transactions = this.all<State["transactions"][number]>("SELECT * FROM transactions WHERE kind<>'opening' ORDER BY day DESC,id DESC");
    const balance = this.get<{ total: number }>("SELECT coalesce(sum(cents),0) total FROM transactions WHERE day<=?",today)!.total;
    const balanceHistory = this.all<{ total: number }>(`SELECT total FROM (
      SELECT id,day,sum(cents) OVER (ORDER BY day,id ROWS UNBOUNDED PRECEDING) total
      FROM transactions WHERE day<=? ORDER BY day DESC,id DESC LIMIT 14
    ) ORDER BY day,id`,today).map(row => row.total);
    const baseline = this.pref("balanceBaselineMonth") === month ? Number(this.pref("balanceBaseline")) :
      this.get<{ total: number }>("SELECT coalesce(sum(cents),0) total FROM transactions WHERE day<?",`${month}-01`)!.total;
    const totals = this.all<{ category: string; cents: number }>(`SELECT category,-sum(cents) cents FROM transactions
      WHERE day>=? AND day<=? AND cents<0 AND kind='expense' GROUP BY category`,`${month}-01`,today);
    const sum = totals.reduce((total,item) => total + item.cents,0);
    return {
      today, metrics, transactions, balance, balanceHistory,
      monthChange: baseline ? Math.round(1000 * (balance - baseline) / Math.abs(baseline)) / 10 : 0,
      spending: categories.map(category => {
        const cents = totals.find(item => item.category === category)?.cents ?? 0;
        return { category,cents,percent:sum ? cents * 100 / sum : 0 };
      }),
      budget: Number(this.pref("budget")),
      events: this.all("SELECT id,day,time,title,icon,done FROM schedule_events ORDER BY day,time,id"),
      memories: this.all("SELECT * FROM memory_entries ORDER BY id DESC"),
      messages: this.all<StoredMessage>("SELECT * FROM (SELECT * FROM chat_messages ORDER BY id DESC LIMIT 200) ORDER BY id").map(decodeMessage),
      workouts: this.all("SELECT * FROM fitness_logs WHERE kind<>'baseline' ORDER BY day DESC,time DESC,id DESC"),
      projects: this.all("SELECT * FROM projects ORDER BY id"),
      goals: this.all("SELECT * FROM goals ORDER BY id"),
      milestones: this.all("SELECT id,goal_id goalId,title,current,target,icon FROM milestones ORDER BY id"),
      contacts: this.all("SELECT * FROM contacts ORDER BY id"),
      interactions: this.all("SELECT id,contact_id contactId,kind,text,day FROM contact_interactions ORDER BY id DESC"),
      devices: this.all("SELECT * FROM smart_home_devices"),
      notifications: this.all("SELECT * FROM notifications ORDER BY id DESC"),
      weather: JSON.parse(this.pref("weather")),
      bridges: this.all("SELECT * FROM bridge_receipts ORDER BY rowid"),
      hud: this.hud(),
      planner: plannerModel() || "Deterministic",
    };
  }

  hud(): HudPayload {
    const now = this.clock();
    const today = localDay(now);
    const time = now.toTimeString().slice(0,5);
    const event = this.get<Event>(`SELECT * FROM schedule_events WHERE done=0 AND (day>? OR (day=? AND time>=?)) ORDER BY day,time,id LIMIT 1`,today,today,time);
    const memory = this.get<{ text: string }>("SELECT text FROM memory_entries WHERE hud=1 ORDER BY id DESC LIMIT 1");
    const notice = this.get<{ text: string }>("SELECT text FROM notifications WHERE important=1 AND read=0 ORDER BY id DESC LIMIT 1");
    const risks = this.all<{ id: string }>("SELECT id FROM smart_home_devices WHERE id IN ('door','garage','security') AND value=0").map(({id}) => id);
    const home = [risks.includes("door") && "Front door unlocked",risks.includes("garage") && "Garage open",risks.includes("security") && "Security disarmed"].filter(Boolean).join(" · ");
    const when = event && (event.day === today ? "Today" : dayLabel(event.day,{month:"short",day:"numeric"}));
    const payload: HudPayload = { version:1,cards:[
      { kind:"event",label:"Next Event",detail:event ? bound(`${when} · ${timeLabel(event.time)} · ${event.title}`) : "Your calendar is clear.",urgent:false },
      { kind:"memory",label:"Jarvis Memory Recall",detail:memory ? bound(memory.text) : "No memories shared.",urgent:false },
      { kind:"home",label:"Smart Home Alert",detail:home || "Everything Is Good!",urgent:!!home },
      { kind:"notice",label:"Urgent Notification",detail:notice ? bound(notice.text) : "You’re all caught up.",urgent:!!notice },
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
    this.atomic(() => {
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
        case "weather": this.setPref("weather",JSON.stringify({ degrees:entry.degrees,condition:entry.condition,observed:today })); break;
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
    });
  }
}

let workstation: Store | undefined;
export function store() {
  workstation ??= new Store(process.env.JARVIS_DB_PATH || resolve(".runtime","jarvis.db"));
  return workstation;
}
