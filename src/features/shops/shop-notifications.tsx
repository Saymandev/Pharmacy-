"use client";

import {useEffect,useRef,useState} from 'react';
import {io,type Socket} from 'socket.io-client';
import {DataSkeleton} from '@/components/ui/skeleton';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {validCatalogPage,type CatalogMeta} from './catalog-contract';
import type {ShopContext} from './shop-contract';
import {createWorkspaceClient} from './workspace-client';

type NotificationRow={id:string;title:string;message:string;createdAt:string;isRead:boolean};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validNotification(value:unknown,context:ShopContext):value is NotificationRow{
 if(!value||typeof value!=='object')return false;
 const row=value as Record<string,unknown>;
 return row.tenantId===context.tenant.id&&row.userId===context.userId
  &&(row.branchId===null||typeof row.branchId==='string'&&uuid.test(row.branchId)&&(context.allBranches||context.branchIds.includes(row.branchId)))
  &&typeof row.id==='string'&&uuid.test(row.id)&&typeof row.title==='string'&&typeof row.message==='string'
  &&typeof row.createdAt==='string'&&Number.isFinite(Date.parse(row.createdAt))&&typeof row.isRead==='boolean';
}

export function ShopNotifications({context}:{context:ShopContext}){
 const {t,language}=useLanguage();
 const client=useRef<ReturnType<typeof createWorkspaceClient>|null>(null);
 const mutation=useRef(false);
 const [rows,setRows]=useState<NotificationRow[]>([]),[meta,setMeta]=useState<CatalogMeta|null>(null),[unreadCount,setUnreadCount]=useState(0);
 const [search,setSearch]=useState(''),[query,setQuery]=useState({page:1,search:'',unread:false});
 const [revision,setRevision]=useState(0),[loading,setLoading]=useState(true),[working,setWorking]=useState(false);
 const [error,setError]=useState(''),[saveError,setSaveError]=useState('');
 const [connection,setConnection]=useState<'connecting'|'live'|'retrying'>('connecting');
 const canUpdate=context.permissions.includes('notification:update');
 useEffect(()=>{
  const session=sessionBoundary.capture().signal,transport=createWorkspaceClient(context.tenant.id,session);
  client.current=transport;
  let active=true,socket:Socket|undefined,retry:ReturnType<typeof setTimeout>|undefined,attempt=0;
  const refresh=()=>setRevision(count=>count+1);
  const close=()=>{active=false;clearTimeout(retry);socket?.removeAllListeners();socket?.disconnect();};
  const schedule=()=>{if(!active)return;clearTimeout(retry);setConnection('retrying');socket?.removeAllListeners();socket?.disconnect();
   retry=setTimeout(()=>void connect(),Math.min(30000,3000*2**Math.min(attempt++,4)));
  };
  async function connect(){
   try{
    const value=await transport.notificationTicket() as {ticket?:unknown;socketUrl?:unknown};
    if(!active)return;
    if(typeof value?.ticket!=='string'||typeof value.socketUrl!=='string')throw new Error('Notification ticket is unavailable.');
    socket=io(value.socketUrl+'/tenant',{transports:['websocket'],reconnection:false,auth:{ticket:value.ticket}});
    socket.on('connect',()=>{attempt=0;setConnection('live');refresh();});
    socket.on('notification:updated',(hint:unknown)=>{
     if(hint&&typeof hint==='object'&&'scope'in hint&&hint.scope==='notifications')refresh();
    });
    socket.on('disconnect',schedule);
    socket.on('connect_error',schedule);
   }catch{schedule();}
  }
  void connect();
  const poll=setInterval(()=>{if(document.visibilityState==='visible')refresh();},60000);
  const visible=()=>{if(document.visibilityState==='visible')refresh();};
  const online=()=>{if(!socket?.connected){clearTimeout(retry);attempt=0;void connect();}refresh();};
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',visible);
  window.addEventListener('online',online);
  session.addEventListener('abort',close,{once:true});
  return()=>{close();clearInterval(poll);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',visible);window.removeEventListener('online',online);session.removeEventListener('abort',close);client.current=null;transport.dispose();};
 },[context.tenant.id]);
 useEffect(()=>{
  const transport=client.current;
  let active=true;
  queueMicrotask(async()=>{
   if(!active||!transport)return;
   setLoading(true);setRows([]);setMeta(null);setUnreadCount(0);setError('');
   try{
    const result=await transport.notifications(query.page,query.search,query.unread);
    if(!active)return;
    const value=result as {data?:unknown;pagination?:unknown;unreadCount?:number};
    const page={data:value?.data,meta:value?.pagination};
    if(!validCatalogPage(page,query.page,(row):row is NotificationRow=>validNotification(row,context))||typeof value.unreadCount!=='number'||!Number.isSafeInteger(value.unreadCount)||value.unreadCount<0)throw new Error('Notifications could not be verified.');
    setRows(page.data);setMeta(page.meta);setUnreadCount(value.unreadCount);
   }catch(cause){if(active)setError(cause instanceof Error?cause.message:'Notifications could not be loaded.');}
   finally{if(active)setLoading(false);}
  });
  return()=>{active=false;};
 },[context,query,revision]);
 async function markRead(id?:string){
  const transport=client.current;
  if(!transport||!canUpdate||mutation.current)return;
  mutation.current=true;setWorking(true);setSaveError('');
  try{
   const value=await transport.readNotification(id) as {count?:unknown};
   if(typeof value?.count!=='number'||!Number.isSafeInteger(value.count)||value.count<0||(id&&value.count>1))throw new Error('Read receipt could not be verified.');
   if(client.current===transport){setQuery(current=>({...current,page:1}));setRevision(count=>count+1);}
  }catch(cause){if(client.current===transport)setSaveError(cause instanceof Error?cause.message:'Notifications could not be updated.');}
  finally{mutation.current=false;if(client.current===transport)setWorking(false);}
 }
 const languageTag=language==='en'?'en-BD':'bn-BD';
 return <section className="tenant-catalog tenant-notifications" aria-label={t('Notifications')}>
  <div className="tenant-bulk-toolbar">
   <strong>{new Intl.NumberFormat(languageTag).format(unreadCount)} {t('Unread')}</strong>
   <span role="status" className="tenant-notification-connection" data-state={connection}>{t(connection==='live'?'Live updates connected':connection==='connecting'?'Connecting to live updates…':'Live updates reconnecting. Refresh remains available.')}</span>
   <button type="button" onClick={()=>setRevision(count=>count+1)}>{t('Refresh')}</button>
   {canUpdate&&<button type="button" disabled={working||loading||!unreadCount} onClick={()=>void markRead()}>{t('Mark all as read')}</button>}
  </div>
  <form className="tenant-bulk-toolbar" onSubmit={event=>{event.preventDefault();setQuery(current=>({...current,page:1,search:search.trim()}));}}>
   <label>{t('Search notifications')}<input value={search} maxLength={200} onChange={event=>setSearch(event.target.value)}/></label>
   <button type="submit">{t('Search')}</button>
   <label><input type="checkbox" checked={query.unread} onChange={event=>setQuery(current=>({...current,page:1,unread:event.target.checked}))}/>{t('Unread only')}</label>
  </form>
  {saveError&&<p role="alert">{t(saveError)}</p>}
  {error?<p role="alert">{t(error)}</p>:loading?<DataSkeleton rows={4}>{t('Loading…')}</DataSkeleton>:rows.length?<ul className="tenant-notification-list">{rows.map(row=><li key={row.id}>
   <article data-unread={!row.isRead||undefined}><header><strong>{row.title}</strong><time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleString(languageTag,{timeZone:'Asia/Dhaka'})}</time></header>
   <p>{row.message}</p>{!row.isRead&&<span className="tenant-notification-unread">{t('Unread')}</span>}{!row.isRead&&canUpdate&&<button type="button" disabled={working} onClick={()=>void markRead(row.id)}>{t('Mark as read')}</button>}</article>
  </li>)}</ul>:<p role="status">{t('No notifications found.')}</p>}
  {meta&&<nav className="tenant-catalog-pages" aria-label={t('Results pages')}><button disabled={!meta.hasPreviousPage} onClick={()=>setQuery(current=>({...current,page:current.page-1}))}>{t('Previous')}</button><button disabled={!meta.hasNextPage} onClick={()=>setQuery(current=>({...current,page:current.page+1}))}>{t('Next')}</button></nav>}
 </section>;
}
