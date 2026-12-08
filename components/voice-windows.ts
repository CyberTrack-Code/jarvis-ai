"use client";

function toWave(chunks:Float32Array[],length:number,sampleRate:number) {
  const input=new Float32Array(length);
  let position=0;
  for (const chunk of chunks) {input.set(chunk,position);position+=chunk.length;}
  const ratio=sampleRate/16000;
  length=Math.floor(length/ratio);
  const wav=new ArrayBuffer(44+length*2);
  const data=new DataView(wav);
  const label=(offset:number,value:string)=>{for (let index=0;index<value.length;index++) data.setUint8(offset+index,value.charCodeAt(index));};
  label(0,"RIFF");data.setUint32(4,wav.byteLength-8,true);label(8,"WAVE");label(12,"fmt ");
  data.setUint32(16,16,true);data.setUint16(20,1,true);data.setUint16(22,1,true);data.setUint32(24,16000,true);
  data.setUint32(28,32000,true);data.setUint16(32,2,true);data.setUint16(34,16,true);label(36,"data");data.setUint32(40,length*2,true);
  let offset=44;
  for (let index=0;index<length;index++) {
    const from=Math.floor(index*ratio);
    const to=Math.max(from+1,Math.floor((index+1)*ratio));
    let sum=0;
    for (let sample=from;sample<to;sample++) sum+=input[sample];
    const value=sum/(to-from);
    data.setInt16(offset,Math.round(32767*Math.max(-1,Math.min(1,value))),true);offset+=2;
  }
  const bytes=new Uint8Array(wav);
  let raw="";
  for (let start=0;start<bytes.length;start+=8192) raw+=String.fromCharCode(...bytes.subarray(start,start+8192));
  return btoa(raw);
}

export async function listenWindows(signal:AbortSignal,onCapture:()=>void) {
  if (!navigator.userAgent.includes("Windows") || !navigator.mediaDevices?.getUserMedia) throw new Error("On-device recognition is unavailable.");
  const microphone=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false});
  let audio:AudioContext|undefined;
  try {
    signal.throwIfAborted();
    audio=new AudioContext();
    const input=audio.createMediaStreamSource(microphone);
    const sampler=audio.createScriptProcessor(4096,1,1);
    const quiet=audio.createGain();
    quiet.gain.value=0;
    const samples:Float32Array[]=[];
    const maxSamples=Math.round(audio.sampleRate*3.5);
    let count=0;
    const capture=new Promise<void>(resolve=>{
      const timer=window.setTimeout(resolve,3800);
      signal.addEventListener("abort",()=>{window.clearTimeout(timer);resolve();},{once:true});
      sampler.onaudioprocess=event=>{
        const frame=event.inputBuffer.getChannelData(0);
        const size=Math.min(maxSamples-count,frame.length);
        if (size>0) {samples.push(frame.slice(0,size));count+=size;}
        if (count>=maxSamples) {window.clearTimeout(timer);resolve();}
      };
    });
    input.connect(sampler);sampler.connect(quiet);quiet.connect(audio.destination);
    await audio.resume();
    onCapture();
    await capture;
    signal.throwIfAborted();
    microphone.getTracks().forEach(track=>track.stop());
    if (count<1000) throw new Error("No audio was available from the selected microphone.");
    const response=await fetch("/api/voice",{method:"POST",headers:{"Content-Type":"application/json"},signal,
      body:JSON.stringify({kind:"recognize",audio:toWave(samples,count,audio.sampleRate)})});
    if (!response.ok) throw new Error("Windows on-device recognition is unavailable.");
    const result:{text:string;confidence:number}=await response.json();
    return result.confidence>0 ? result.text.trim() : "";
  } finally {
    microphone.getTracks().forEach(track=>track.stop());
    await audio?.close().catch(()=>{});
  }
}

let playback:{player:HTMLAudioElement;url:string}|undefined;
let sequence=0;

export function stopWindowsSpeech() {
  sequence++;
  if (playback) {
    playback.player.pause();
    URL.revokeObjectURL(playback.url);
    playback=undefined;
  }
}

export async function speakWindows(text:string) {
  stopWindowsSpeech();
  const requested=sequence;
  try {
    const response=await fetch("/api/voice",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"speak",text})});
    if (!response.ok) return false;
    const audio=await response.blob();
    if (sequence!==requested) return true;
    const url=URL.createObjectURL(audio);
    const player=new Audio(url);
    playback={player,url};
    player.addEventListener("ended",()=>{if (playback?.player===player) stopWindowsSpeech();},{once:true});
    try {await player.play();return true;}
    catch {if (playback?.player===player) stopWindowsSpeech();return false;}
  } catch {return false;}
}
