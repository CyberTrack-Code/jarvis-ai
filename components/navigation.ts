export const views = {
  home: {label:"Home",icon:"home",subtitle:"Everything You Need, All In One Place."},
  fitness: {label:"Fitness",icon:"dumbbell",subtitle:"Stronger body. Healthier mind."},
  goals: {label:"Goals",icon:"target",subtitle:"Big Dreams. Real Progress."},
  money: {label:"Money",icon:"wallet",subtitle:"Grow Today. Secure Tomorrow."},
  projects: {label:"Projects",icon:"rocket",subtitle:"Build What Matters."},
  relationships: {label:"Relationships",icon:"users",subtitle:"Better People. A Happier You."},
  today: {label:"Today",icon:"calendar",subtitle:"Small Steps. Big Results."},
  chat: {label:"Chat",icon:"bot",subtitle:"Always Here For You."},
  hud: {label:"Glasses HUD",icon:"glasses",subtitle:"Meta Glasses companion preview"},
  "smart-home": {label:"Smart Home",icon:"shield",subtitle:"Your Space. Your Peace."},
  notifications: {label:"Notifications",icon:"bell",subtitle:""},
  settings: {label:"Settings",icon:"settings",subtitle:"Your Jarvis workstation"},
} as const;
export type View = keyof typeof views;
export type Navigate = (view:View,options?:{ day?:string; action?:string; item?:number; prompt?:string }) => void;
export const viewKeys = Object.keys(views) as View[];
