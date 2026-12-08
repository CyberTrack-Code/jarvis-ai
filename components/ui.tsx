"use client";

import {
  Activity,ArrowDownLeft,ArrowDownUp,ArrowLeft,ArrowRight,ArrowUpRight,Bell,BookOpen,Bot,CalendarDays,ChartPie,Check,ChevronLeft,
  ChevronRight,CircleCheckBig,Cloud,CloudRain,CloudSnow,CloudSun,CodeXml,Coins,Command,DollarSign,Droplet,Dumbbell,
  Ellipsis,FileText,Flame,Footprints,GitBranch,Glasses,Heart,House,LayoutGrid,Lightbulb,Laptop,Lock,MapPin,Megaphone,
  Menu,MessageCircle,Mic,Minus,Mountain,Music,Palette,Paperclip,Phone,Plane,Plus,Radio,Rocket,Search,Send,
  Settings,ShieldCheck,ShoppingBag,ShoppingCart,Smartphone,Snowflake,Sparkles,Sun,Target,Thermometer,Trash2,Trophy,
  User,UserPlus,Users,Utensils,Video,Wallet,Waves,Warehouse,X,
} from "lucide-react";
import { createContext,useContext,useEffect,useRef,type ComponentProps,type ReactNode } from "react";

const icons = {
  activity:Activity, deposit:ArrowDownLeft,transfer:ArrowDownUp,back:ArrowLeft,arrow:ArrowRight,up:ArrowUpRight,
  bell:Bell,book:BookOpen,bot:Bot,calendar:CalendarDays,pie:ChartPie,check:Check,left:ChevronLeft,right:ChevronRight,
  done:CircleCheckBig,cloud:Cloud,rain:CloudRain,snow:CloudSnow,cloudSun:CloudSun,code:CodeXml,coins:Coins,
  command:Command,dollar:DollarSign,drop:Droplet,dumbbell:Dumbbell,more:Ellipsis,file:FileText,fire:Flame,
  steps:Footprints,timeline:GitBranch,glasses:Glasses,heart:Heart,home:House,grid:LayoutGrid,light:Lightbulb,
  laptop:Laptop,lock:Lock,pin:MapPin,megaphone:Megaphone,menu:Menu,chat:MessageCircle,mic:Mic,minus:Minus,
  mountain:Mountain,music:Music,palette:Palette,paperclip:Paperclip,phone:Phone,plane:Plane,plus:Plus,radio:Radio,
  rocket:Rocket,search:Search,send:Send,settings:Settings,shield:ShieldCheck,bag:ShoppingBag,cart:ShoppingCart,
  smartphone:Smartphone,ac:Snowflake,sparkle:Sparkles,sun:Sun,target:Target,thermometer:Thermometer,
  trash:Trash2,trophy:Trophy,user:User,addUser:UserPlus,users:Users,utensils:Utensils,video:Video,
  wallet:Wallet,waves:Waves,garage:Warehouse,close:X,
};

export function Icon({name,size=21}:{name:string;size?:number}) {
  const Shape = Object.hasOwn(icons,name) ? icons[name as keyof typeof icons] : Sparkles;
  return <Shape aria-hidden="true" size={size} strokeWidth={2.15}/>;
}

export function Emblem({icon,tone=""}:{icon:string;tone?:string}) {
  return <span className={`emblem ${tone}`}><Icon name={icon}/></span>;
}

export function Orb({className=""}:{className?:string}) {
  return <span className={`orb ${className}`} aria-hidden="true"><i/><i/><i/></span>;
}

export function Section({title,action,children,className=""}:{title:string;action?:ReactNode;children:ReactNode;className?:string}) {
  return <section className={`section ${className}`}>
    <div className="section-head"><h2>{title}</h2>{action}</div>
    {children}
  </section>;
}

export function Button({icon,children,className="",type="button",...props}:ComponentProps<"button"> & {icon?:string}) {
  return <button type={type} className={`button ${className}`} {...props}>{icon && <Icon name={icon} size={17}/>}<span>{children}</span></button>;
}

export function IconButton({icon,label,className="",...props}:ComponentProps<"button"> & {icon:string;label:string}) {
  return <button type="button" className={`icon-button ${className}`} aria-label={label} title={label} {...props}><Icon name={icon} size={18}/></button>;
}

export function Tile({icon,label,onClick}:{icon:string;label:string;onClick:()=>void}) {
  return <button type="button" className="glass tile" onClick={onClick}><Emblem icon={icon}/><span>{label}</span></button>;
}

export function Filters<T extends string>({options,value,onSelect,labels,label}:{options:readonly T[]; value:T; onSelect:(value:T)=>void;labels?:Partial<Record<T,string>>;label:string}) {
  return <div className="glass filters" role="group" aria-label={label}>
    {options.map(option => <button type="button" key={option} aria-pressed={option===value} onClick={() => onSelect(option)}>{labels?.[option] ?? option}</button>)}
  </div>;
}

export function Progress({value,label}:{value:number;label:string}) {
  const percent = Math.min(100,Math.max(0,value));
  return <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}><span style={{width:`${percent}%`}}/></div>;
}

export function Empty({children}:{children:ReactNode}) {
  return <div className="empty">{children}</div>;
}

export const ActionError = createContext("");

export function Modal({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const error = useContext(ActionError);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    element?.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
    return () => { if (element?.open) element.close(); };
  },[]);
  return <dialog className="glass modal" ref={dialog} aria-labelledby="modal-title" onCancel={event => {event.preventDefault();onClose();}}>
    <div className="modal-head"><h2 id="modal-title">{title}</h2><IconButton icon="close" label="Close dialog" onClick={onClose}/></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {children}
  </dialog>;
}

export const currency = (cents:number,decimals=true) => new Intl.NumberFormat("en-US",{
  style:"currency",currency:"USD",maximumFractionDigits:decimals ? 2 : 0,minimumFractionDigits:decimals ? 2 : 0,
}).format(cents / 100);

export const whole = (value:number) => new Intl.NumberFormat("en-US",{ maximumFractionDigits:0 }).format(value);
export const hours = (minutes:number) => `${Number((minutes/60).toFixed(1))} hr`;
export const clockTime = () => new Date().toTimeString().slice(0,5);
