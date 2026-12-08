export const demoDay = "2026-06-24";
export const categories = ["Needs", "Wants", "Savings", "Investments"] as const;
export const contactGroups = ["Friends", "Family", "Partner", "Community"] as const;
export const statuses = ["Online", "Active", "Offline"] as const;
export const bridges = ["Oura", "Health", "Fitness", "Cal AI", "Quizlet", "Cash App"] as const;
export const weatherConditions = ["Sunny", "Partly cloudy", "Cloudy", "Rain", "Snow"] as const;
export const planTemplate = [
  ["07:00", "Morning Workout", "dumbbell"],
  ["09:00", "Study / Work", "laptop"],
  ["12:30", "Lunch", "utensils"],
  ["14:00", "Project Work", "code"],
  ["18:00", "Call Family", "phone"],
] as const;

export type PlanBlock = { time: string; title: string; icon: string };
export type Memory = { id: number; text: string; hud: number; confidence?:number; tags?:string[] };
export type Event = { id: number; day: string; time: string; title: string; icon: string; done: number };
export type ToolReceipt = { id:number; name:string; receipt:string; status:"done"|"proposed"|"declined"|"failed"; expires?:number|null };
export type Message = { id: number; role: "user" | "assistant"; text: string; plan: PlanBlock[] | null; day: string | null; added: number; tools?:ToolReceipt[]; status?:string };
export type Workout = { id: number; day: string; title: string; kind: string; time: string; minutes: number; steps: number; calories: number; miles: number };
export type Transaction = { id: number; day: string; title: string; category: string; cents: number; kind: string };
export type ProgressItem = { id: number; title: string; progress: number; icon: string; note: string; updated: string };
export type Milestone = { id: number; goalId: number; title: string; current: number; target: number; icon: string };
export type Contact = { id: number; name: string; category: string; status: string; recent: string; note: string };
export type Interaction = { id: number; contactId: number; kind: string; text: string; day: string };
export type Device = { id: string; name: string; value: number };
export type Notice = { id: number; category: string; text: string; read: number; important: number; recent: string };
export type Bridge = { name: string; records: number; imported: string };
export type HudCard = { kind: "event" | "memory" | "home" | "notice"; label: string; detail: string; urgent: boolean };
export type HudPayload = { version: 1; cards: HudCard[] };
export type State = {
  today: string;
  events: Event[];
  memories: Memory[];
  messages: Message[];
  workouts: Workout[];
  metrics: { steps: number; calories: number; minutes: number; miles: number };
  transactions: Transaction[];
  balance: number;
  balanceHistory: number[];
  monthChange: number;
  spending: { category: string; cents: number; percent: number }[];
  budget: number;
  projects: ProgressItem[];
  goals: ProgressItem[];
  milestones: Milestone[];
  contacts: Contact[];
  interactions: Interaction[];
  devices: Device[];
  notifications: Notice[];
  weather: { degrees: number; condition: string; observed: string };
  bridges: Bridge[];
  hud: HudPayload;
  planner: string;
  agentProvider: string;
  weatherCity: string;
  briefing: import("./briefing.ts").Briefing;
};
