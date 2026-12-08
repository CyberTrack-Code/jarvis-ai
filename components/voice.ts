"use client";

import { useEffect,useRef,useState } from "react";
import { listenWindows,speakWindows,stopWindowsSpeech } from "./voice-windows";

interface LocalRecognition {
  lang:string;
  processLocally:boolean;
  continuous:boolean;
  interimResults:boolean;
  onresult:((event:{resultIndex:number;results:ArrayLike<ArrayLike<{transcript:string}>>})=>void) | null;
  onerror:((event:{error:string})=>void) | null;
  onend:(()=>void) | null;
  start():void;
  abort():void;
}
type Recognition = (new ()=>LocalRecognition) & {
  available?:(options:{langs:string[];processLocally:boolean})=>Promise<string>;
};

export function useVoice(onCommand:(value:string)=>void,wakeWord:boolean) {
  const [message,setMessage]=useState("");
  const [listening,setListening]=useState(false);
  const recognition=useRef<LocalRecognition|null>(null);
  const capture=useRef<AbortController|null>(null);
  useEffect(()=>()=>{recognition.current?.abort();capture.current?.abort();},[]);
  async function listen() {
    if (listening || capture.current) {recognition.current?.abort();capture.current?.abort();return;}
    const browser=window as Window & {SpeechRecognition?:Recognition;webkitSpeechRecognition?:Recognition};
    const Engine=browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    try {
      if (!Engine?.available || await Engine.available({langs:["en-US"],processLocally:true}).catch(()=>"unavailable")!=="available") {
        const abort=new AbortController();
        capture.current=abort;
        setMessage("Allow microphone access for Windows on-device speech.");
        try {
          const words=await listenWindows(abort.signal,()=>{
            setListening(true);
            setMessage(wakeWord ? "Say “Hey Jarvis” followed by your command." : "Listening on this PC…");
          });
          const wake=/^hey[\s,]+jarvis\b[\s,:.!-]*/i.exec(words);
          const command=wake ? words.slice(wake[0].length) : wakeWord ? "" : words;
          if (command) {onCommand(command);setMessage("Voice command ready to review.");}
          else setMessage(wakeWord?"No command after “Hey Jarvis” was recognized.":"No speech was recognized.");
        } catch (error) {
          setMessage(abort.signal.aborted ? "Microphone stopped." : error instanceof Error && error.name==="NotAllowedError" ?
            "Microphone access was denied." : "On-device speech is unavailable on this browser or device.");
        } finally {capture.current=null;setListening(false);}
        return;
      }
      const speech=new Engine();
      recognition.current=speech;
      speech.lang="en-US";speech.processLocally=true;speech.continuous=wakeWord;speech.interimResults=false;
      let awake=!wakeWord;
      speech.onresult=event=>{
        for (let index=event.resultIndex;index<event.results.length;index++) {
          const words=event.results[index][0].transcript.trim();
          const wake=/^hey[\s,]+jarvis\b[\s,:.!-]*/i.exec(words);
          if (!awake && !wake) continue;
          const command=wake ? words.slice(wake[0].length) : words;
          awake=true;
          if (!command) {setMessage("Listening for your command…");continue;}
          onCommand(command);speech.abort();setMessage("Voice command ready to review.");break;
        }
      };
      speech.onerror=event=>{if (event.error!=="aborted") setMessage("The microphone is unavailable.");};
      speech.onend=()=>setListening(false);
      setListening(true);setMessage(wakeWord ? "Say “Hey Jarvis” followed by your command." : "Listening…");
      speech.start();
    } catch {setListening(false);setMessage("On-device speech recognition is unavailable.");}
  }
  return {listen,listening,message};
}

export async function speakLocal(text:string) {
  const speech=text.replace(/[*#`]/g,"").trim().slice(0,320);
  if (!speech) return false;
  if (!("speechSynthesis" in window)) return speakWindows(speech);
  const engine=window.speechSynthesis;
  const voice=engine.getVoices().find(item => item.localService && item.lang.toLowerCase().startsWith("en"));
  if (!voice) return speakWindows(speech);
  try {
    stopWindowsSpeech();
    engine.cancel();
    const utterance=new SpeechSynthesisUtterance(speech);
    utterance.voice=voice;engine.speak(utterance);
    return true;
  } catch {return speakWindows(speech);}
}

export function stopSpeech() {
  stopWindowsSpeech();
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}
