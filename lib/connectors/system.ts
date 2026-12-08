import { cpus,freemem,totalmem } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const exec=promisify(execFile);
const poll="Add-Type -AssemblyName System.Windows.Forms; $b=[Windows.Forms.SystemInformation]::PowerStatus; $d=Get-CimInstance Win32_SoundDevice -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'OK' } | Select-Object -First 1 -ExpandProperty Name; @{battery=[int]($b.BatteryLifePercent*100);power=$b.PowerLineStatus.ToString();batteryStatus=$b.BatteryChargeStatus.ToString();audio=$d} | ConvertTo-Json -Compress";
function cpu() {
  return cpus().reduce((sum,core)=>({idle:sum.idle+core.times.idle,total:sum.total+Object.values(core.times).reduce((time,value)=>time+value,0)}),{idle:0,total:0});
}
let previous=cpu();
let usage=0;
let next=0;
let pending=false;
let windows:{battery:number|null;power:string;audio:string}={battery:null,power:"Unavailable",audio:"Unavailable"};
export function telemetry() {
  const sample=cpu();
  const elapsed=sample.total-previous.total;
  if (elapsed>0) {usage=Math.round(100*(1-(sample.idle-previous.idle)/elapsed));previous=sample;}
  if (process.platform==="win32" && !pending && Date.now()>=next) {
    pending=true;
    void exec("powershell.exe",["-NoLogo","-NoProfile","-NonInteractive","-Command",poll],{windowsHide:true,timeout:6000,maxBuffer:16000})
      .then(({stdout})=>{
        const data=JSON.parse(stdout.trim());
        const available=typeof data.battery==="number" && data.battery>=0 && data.battery<=100 && !String(data.batteryStatus).includes("NoSystemBattery");
        windows={battery:available ? data.battery : null,power:data.power==="Online"?"AC power":data.power==="Offline"?"Battery power":"Unknown power",
          audio:typeof data.audio==="string" ? data.audio.trim().slice(0,75) : "No active audio device detected"};
      }).catch(()=>{}).finally(()=>{pending=false;next=Date.now()+30000;});
  }
  return {cpu:Math.min(100,Math.max(0,usage)),ram:Math.round(100*(1-freemem()/totalmem())),...windows};
}
