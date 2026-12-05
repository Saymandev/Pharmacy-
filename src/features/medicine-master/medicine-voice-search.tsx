'use client';
import {useEffect,useRef,useState} from 'react';
import {Mic,MicOff} from 'lucide-react';
type Recognition={lang:string;continuous:boolean;interimResults:boolean;maxAlternatives:number;
  onresult:((event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;
  onerror:((event:{error:string})=>void)|null;onend:(()=>void)|null;start:()=>void;abort:()=>void};
type SpeechWindow=Window&{SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
export function MedicineVoiceSearch({onText,disabled=false,compact=false}:{onText:(text:string)=>void;disabled?:boolean;compact?:boolean}){
  const [lang,setLang]=useState('bn-BD'),[listening,setListening]=useState(false),[message,setMessage]=useState('');
  const current=useRef<Recognition|null>(null);
  const callback=useRef(onText);
  useEffect(()=>{callback.current=onText;},[onText]);
  useEffect(()=>()=>{const r=current.current;current.current=null;if(r){r.onresult=null;r.onerror=null;r.onend=null;r.abort();}},[]);
  function stop(){
    const r=current.current;current.current=null;if(r){r.onresult=null;r.onerror=null;r.onend=null;r.abort();}
    setListening(false);
  }
  function start(){
    if(listening){stop();return;}
    const w=window as SpeechWindow,Speech=w.SpeechRecognition||w.webkitSpeechRecognition;
    if(!Speech){setMessage('Voice search is unavailable in this browser. টাইপ করে খুঁজুন।');return;}
    if(!window.isSecureContext){setMessage('Voice search requires HTTPS.');return;}
    const r=new Speech();r.lang=lang;r.continuous=false;r.interimResults=false;r.maxAlternatives=1;current.current=r;
    r.onresult=event=>{if(current.current!==r)return;const text=event.results[0]?.[0]?.transcript?.trim().slice(0,120);if(text){callback.current(text);setMessage('Check the recognized medicine name before applying search. / নাম যাচাই করে সার্চ করুন।');}};
    r.onerror=event=>{if(current.current!==r)return;setMessage(event.error==='not-allowed'?'Microphone permission denied. মাইক্রোফোন অনুমতি দিন।':'Voice recognition failed. Try again or type the medicine name.');setListening(false);current.current=null;};
    r.onend=()=>{if(current.current!==r)return;current.current=null;setListening(false);};
    try{setMessage('');setListening(true);r.start();}catch{current.current=null;setListening(false);setMessage('Could not start microphone. Use typed search.');}
  }
  return <div className="master-voice-search" style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap'}}>
    <select aria-label="Voice search language" value={lang} disabled={listening||disabled} onChange={e=>setLang(e.target.value)}><option value="bn-BD">বাংলা</option><option value="en-US">English</option></select>
    <button type="button" disabled={disabled&&!listening} aria-pressed={listening} onClick={start} aria-label={listening?"Stop voice search":"Voice search"} title="Voice search / ভয়েস সার্চ — browser speech service may process audio">{listening?<MicOff size={16}/>:<Mic size={16}/>} {compact?null:listening?'Stop / বন্ধ':'Voice search'}</button>
    {!compact&&<small>Browser speech service may process audio. / ব্রাউজারের ভয়েস সেবা অডিও প্রক্রিয়া করতে পারে।</small>}
    {message&&<small role="status" style={{flexBasis:'100%'}}>{message}</small>}
  </div>;
}
