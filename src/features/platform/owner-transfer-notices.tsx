"use client";
import {useCallback,useEffect,useState} from 'react';
import {io,type Socket} from 'socket.io-client';
import {useAuth} from '@/components/providers/auth-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {OWNER_TRANSFER_NOTICES_CHANGED,ownerTransferSocketUrl,validOwnerTransferNotices,validOwnerTransferTicket,type OwnerTransferNotice} from './owner-transfer-notice-policy';

const enabled=process.env.NEXT_PUBLIC_OWNER_TRANSFER_NOTIFICATIONS_ENABLED==='true';
const url=ownerTransferSocketUrl(process.env.NEXT_PUBLIC_OWNER_TRANSFER_SOCKET_URL);
const endpoint='/api/backend/owner-transfer-notifications';
type Envelope={success?:unknown;data?:unknown;message?:unknown};

async function responseData(path:string,init:RequestInit,signal:AbortSignal):Promise<unknown>{
 const r=await fetch(`${endpoint}${path}`,{credentials:'same-origin',cache:'no-store',...init,signal});
 const envelope=await r.json() as Envelope;
 if(!r.ok||envelope.success!==true)throw Error(typeof envelope.message==='string'?envelope.message:'Owner transfer notices unavailable');
 return envelope.data;
}

/** Authenticated history first; the socket carries only re-fetch hints, never account data. */
export function OwnerTransferNotices({operator=false,onOpenShop}:{operator?:boolean;onOpenShop?:(tenantId:string)=>void}){
 const {status,user}=useAuth();
 const [items,setItems]=useState<OwnerTransferNotice[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[live,setLive]=useState(false),[refresh,setRefresh]=useState(0);
 const refreshNow=useCallback(()=>setRefresh(v=>v+1),[]);
 useEffect(()=>{
  if(!enabled||status!=='authenticated'||!user)return;
  let active=true,latestLoad=0;const boundary=sessionBoundary.capture(),abort=new AbortController();
  const onSession=()=>abort.abort();boundary.signal.addEventListener('abort',onSession,{once:true});
  let socket:Socket|undefined,backoff:ReturnType<typeof setTimeout>|undefined;
  const load=async()=>{
   const revision=++latestLoad;
   try{
    const data=await responseData('',{method:'GET'},abort.signal);
    if(!validOwnerTransferNotices(data))throw Error('Notification history could not be verified');
    if(active&&revision===latestLoad&&boundary.isCurrent()){setItems(data.items);setError('');window.dispatchEvent(new Event(OWNER_TRANSFER_NOTICES_CHANGED));}
   }catch(e){if(active&&revision===latestLoad&&!abort.signal.aborted&&boundary.isCurrent())setError(e instanceof Error?e.message:'Could not load notices');}
   finally{if(active&&revision===latestLoad)setLoading(false);}
  };
  void load();
  const poll=setInterval(()=>{if(!document.hidden)void load();},45_000);
  const onVisible=()=>{if(!document.hidden)void load();};document.addEventListener('visibilitychange',onVisible);
  if(url){
   const start=()=>{
    if(!active)return;
    socket=io(url,{autoConnect:false,transports:['websocket'],reconnection:true,reconnectionDelay:1500,reconnectionDelayMax:12000,timeout:8000,
     auth:callback=>{
      void responseData('/socket-ticket',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'},abort.signal).then(ticket=>{
       if(!validOwnerTransferTicket(ticket))throw Error('Invalid socket ticket');
       callback({ticket:ticket.ticket});
      }).catch(()=>{if(active)callback({ticket:''});});
     },
    });
    socket.on('connect',()=>{if(active){setLive(true);void load();}});
    socket.on('owner-transfer:changed',(hint:unknown)=>{if(active&&hint&&typeof hint==='object'&&'scope'in hint&&hint.scope==='owner-transfer')void load();});
    socket.on('disconnect',()=>{if(active)setLive(false);});
    socket.on('connect_error',()=>{if(!active)return;setLive(false);if(socket&&!socket.active){backoff=setTimeout(()=>{if(active)socket?.connect();},12000);}});
    socket.connect();
   };
   start();
  }
  return()=>{active=false;abort.abort();boundary.signal.removeEventListener('abort',onSession);clearInterval(poll);document.removeEventListener('visibilitychange',onVisible);if(backoff)clearTimeout(backoff);socket?.removeAllListeners();socket?.disconnect();};
 },[status,user?.id,refresh]);
 if(!enabled||status!=='authenticated'||!user)return null;
 return <section className="owner-consent" aria-label="Ownership transfer notification history" style={{marginBlock:16}}>
  <header style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12}}><h2>Ownership transfer updates</h2><button type="button" onClick={refreshNow}>Refresh</button></header>
  <p role="status">{live?'Live updates connected':'History updates automatically every 45 seconds when this page is visible.'} Only an EXECUTED status means the ownership transfer was recorded as complete.</p>
  {error&&<p role="alert">{error}</p>}
  {loading?<p>Loading transfer history…</p>:items.length===0?<p>No ownership transfer requests are visible to this account.</p>:<ul style={{display:'grid',gap:12,paddingInlineStart:22}}>{items.map(row=><li key={row.requestId}>
    <strong>{row.shopName}</strong> — {row.status.replaceAll('_',' ')} <small>({row.actor.replaceAll('_',' ').toLowerCase()})</small>
    <div><time dateTime={row.updatedAt}>{new Date(row.updatedAt).toLocaleString('en-BD',{timeZone:'Asia/Dhaka'})}</time> · {operator?<button type="button" onClick={()=>onOpenShop?.(row.targetTenantId)} disabled={!onOpenShop}>Open shop review</button>:<a href={`/owner-change#request=${encodeURIComponent(row.requestId)}`}>Review request</a>}</div>
   </li>)}</ul>}
 </section>;
}
