import { spawn } from "node:child_process";
import { resolve } from "node:path";

export function pcmWave(audio:Buffer) {
  if (audio.length<46 || audio.length>128044 || audio.length%2!==0) return false;
  return audio.toString("ascii",0,4)==="RIFF" && audio.toString("ascii",8,16)==="WAVEfmt " &&
    audio.readUInt32LE(4)===audio.length-8 && audio.readUInt32LE(16)===16 &&
    audio.readUInt16LE(20)===1 && audio.readUInt16LE(22)===1 &&
    audio.readUInt32LE(24)===16000 && audio.readUInt32LE(28)===32000 &&
    audio.readUInt16LE(32)===2 && audio.readUInt16LE(34)===16 &&
    audio.toString("ascii",36,40)==="data" && audio.readUInt32LE(40)===audio.length-44;
}

export function windowsSpeech(payload:unknown,signal?:AbortSignal):Promise<string> {
  return new Promise((complete,reject)=>{
    const child=spawn("powershell.exe",["-NoLogo","-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass","-File",
      resolve("scripts","speech-windows.ps1")],{
      windowsHide:true,signal:signal ? AbortSignal.any([signal,AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
      stdio:["pipe","pipe","ignore"],
    });
    let output="";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data",chunk=>{
      output+=chunk;
      if (output.length>3000000) {child.kill();reject(new Error("Speech output exceeded its limit."));}
    });
    child.on("error",reject);
    child.on("close",code=>code===0 ? complete(output.trim()) : reject(new Error("Windows speech could not process this request.")));
    child.stdin.on("error",()=>{ /* Process exit or cancellation closes stdin. */ });
    child.stdin.end(Buffer.from(JSON.stringify(payload),"utf8"));
  });
}
