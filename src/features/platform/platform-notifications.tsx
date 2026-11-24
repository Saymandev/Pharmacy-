"use client";

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {BellRing,RefreshCw,RotateCcw,Send,ShieldCheck} from 'lucide-react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import {DataSkeleton} from '@/components/ui/skeleton';
import {createCommercialClient} from './commercial-client';
import {PlatformAnnouncementDialog} from './platform-announcement-dialog';
import './platform-notifications.css';

type DeliveryStatus='PENDING'|'RETRY'|'SENDING'|'SENT'|'FAILED'|'CANCELED';
type Reminder={id:string;targetTenantId:string;targetTenant:{name:string};stage:string;status:DeliveryStatus;attempts:number;scheduledAt:string;nextAttemptAt:string;lastFailure:string|null;sentAt:string|null;createdAt:string};
type InvitationEmail={enabled:boolean;counts:Partial<Record<DeliveryStatus,number>>};
type Directory={invitationEmail?:InvitationEmail;deliveryEnabled?:boolean;items:Reminder[];total:number;page:number;limit:number;statusCounts:Partial<Record<DeliveryStatus,number>>};
const statuses:readonly DeliveryStatus[]=['PENDING','RETRY','SENDING','SENT','FAILED','CANCELED'];
const stages:Record<string,string>={ANNOUNCEMENT:'Announcement',INVOICE_ISSUED:'Invoice issued',INVOICE_SETTLED:'Invoice settled',TRIAL_7D:'Trial ends in 7 days',TRIAL_1D:'Trial ends tomorrow',RENEWAL_7D:'Renewal in 7 days',RENEWAL_1D:'Renewal tomorrow',GRACE_1D:'Grace period ends tomorrow'};
function validInvitationEmail(value:unknown):value is InvitationEmail{
 if(!value||typeof value!=='object')return false;
 const candidate=value as InvitationEmail;
 return typeof candidate.enabled==='boolean'&&!!candidate.counts&&typeof candidate.counts==='object'&&
  !Array.isArray(candidate.counts)&&Object.entries(candidate.counts).every(([key,count])=>
   statuses.includes(key as DeliveryStatus)&&Number.isInteger(count)&&count>=0);
}
function validDirectory(value:unknown):value is Directory{
 if(!value||typeof value!=='object')return false;const o=value as Directory;
 return (o.invitationEmail===undefined||validInvitationEmail(o.invitationEmail))&&(o.deliveryEnabled===undefined||typeof o.deliveryEnabled==='boolean')&&Array.isArray(o.items)&&o.items.every(x=>x&&typeof x.id==='string'&&typeof x.targetTenantId==='string'&&typeof x.targetTenant?.name==='string'&&statuses.includes(x.status)&&Number.isInteger(x.attempts)&&typeof x.stage==='string'&&Number.isFinite(Date.parse(x.createdAt)))&&Number.isInteger(o.total)&&o.total>=0&&Number.isInteger(o.page)&&o.page>=1&&Number.isInteger(o.limit)&&!!o.statusCounts&&typeof o.statusCounts==='object';
}

export function PlatformNotifications({canManage,blocked}:{canManage:boolean;blocked:boolean}){
 const {t,language}=useLanguage(),client=useRef<ReturnType<typeof createCommercialClient>|null>(null),alive=useRef(false),guard=useRef(false);
 const [filter,setFilter]=useState<DeliveryStatus|''>(''),[page,setPage]=useState(1),[revision,setRevision]=useState(0),[data,setData]=useState<Directory|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [reason,setReason]=useState(''),[showScan,setShowScan]=useState(false),[retryId,setRetryId]=useState<string|null>(null),[retryReason,setRetryReason]=useState('');
 const [showAnnouncement,setShowAnnouncement]=useState(false);
 const [queued,setQueued]=useState<number|null>(null);
 const locked=blocked||busy;
 const refresh=useCallback(()=>setRevision(x=>x+1),[]);
 useEffect(()=>{const transport=createCommercialClient(sessionBoundary.capture().signal);client.current=transport;alive.current=true;return()=>{alive.current=false;transport.dispose();client.current=null;};},[]);
 useEffect(()=>{let current=true;queueMicrotask(()=>{if(!current||!client.current)return;setLoading(true);setData(null);setError('');
  void client.current.request<unknown>(`operations/notifications?${new URLSearchParams({page:String(page),limit:'20',...(filter?{status:filter}:{})})}`).then(result=>{
   if(!current)return;if(!validDirectory(result))throw new Error('Notification history could not be verified.');setData(result);
  }).catch(cause=>{if(current)setError(cause instanceof Error?cause.message:'Notifications could not be loaded.');}).finally(()=>{if(current)setLoading(false);});
 });return()=>{current=false;};},[page,filter,revision]);
 async function submit(action:'scan'|'retry',event:FormEvent){event.preventDefault();if(!canManage||locked||guard.current||!client.current)return;
  const why=(action==='scan'?reason:retryReason).trim();if(why.length<5||why.length>1000){setError('Write a reason of at least 5 characters.');return;}
  guard.current=true;setBusy(true);setError('');setNotice('');
  try{const path=action==='scan'?'operations/notifications/scan':`operations/notifications/${retryId}/retry`;
   const result=await client.current.request<unknown>(path,'POST',{reason:why},crypto.randomUUID());if(!result||typeof result!=='object')throw new Error('Operation result could not be verified.');
   if(!alive.current)return;setNotice(action==='scan'?'Reminder scan completed. Review the delivery queue.':'Failed notification queued for retry.');setShowScan(false);setReason('');setRetryId(null);setRetryReason('');setPage(1);refresh();
  }catch(cause){if(alive.current){setError(cause instanceof Error?cause.message:'Operation could not be confirmed.');refresh();}}
  finally{guard.current=false;if(alive.current)setBusy(false);}
 }
 const date=(value:string)=>new Date(value).toLocaleString(language==='bn'?'bn-BD':'en-BD',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'});
 return <section className="platform-notifications" aria-label={t('Notifications & operations')}>
  <header className="platform-notifications-header"><div><p className="platform-notifications-eyebrow"><BellRing size={17}/>{t('OPERATIONS')}</p><h2>{t('Notifications & operations')}</h2><p>{t('Subscription reminders, billing notices and delivery history across shops.')}</p></div><div className="platform-notifications-actions"><button type="button" disabled={locked||loading} onClick={refresh}><RefreshCw size={16}/>{t('Refresh')}</button>{canManage&&<button type="button" disabled={locked} onClick={()=>setShowScan(value=>!value)}><Send size={16}/>{t('Generate reminders')}</button>}{canManage&&<button type="button" className="shops-primary-action" disabled={locked} onClick={()=>setShowAnnouncement(true)}>{t('Send announcement')}</button>}</div></header>
  <aside className="platform-notifications-help"><ShieldCheck size={18}/><span>{t('Only shops with an administrative contact can receive reminders. Sending requires the backend worker and email provider to be configured.')}</span></aside>
  {data?.deliveryEnabled!==undefined&&<p role="status" className="platform-notifications-help">{t(data.deliveryEnabled?'Automatic email delivery is enabled.':'Automatic email delivery is off. Reminders are not being sent.')}</p>}
  {showScan&&canManage&&<form className="platform-notifications-reason" onSubmit={event=>void submit('scan',event)}><label>{t('Reason for generating reminders')}<textarea required minLength={5} maxLength={1000} value={reason} onChange={event=>setReason(event.target.value)} placeholder={t('Example: Scheduled daily subscription reminder scan')}/></label><div><button type="button" disabled={busy} onClick={()=>setShowScan(false)}>{t('Cancel')}</button><button type="submit" disabled={locked||reason.trim().length<5}>{t(busy?'Working…':'Run reminder scan')}</button></div></form>}
  {showAnnouncement&&<PlatformAnnouncementDialog onClose={()=>setShowAnnouncement(false)} onQueued={count=>{
   setShowAnnouncement(false);setQueued(count);refresh();
  }}/>}
  {queued!==null&&<p role="status">{t('Announcement queued')}: {queued}</p>}
  {notice&&<p role="status" className="platform-notifications-success">{t(notice)}</p>}
  {error&&<p role="alert" className="platform-notifications-error">{t(error)}</p>}
  {data&&<div className="platform-notifications-stats" aria-label={t('Delivery status overview')}>{(['PENDING','RETRY','SENT','FAILED'] as const).map(status=><div key={status}><small>{t(status)}</small><strong>{data.statusCounts[status]??0}</strong></div>)}</div>}
  {data?.invitationEmail&&<details className="platform-notifications-help platform-invitation-email-summary">
   <summary>{t('Invitation email delivery')}</summary>
   <p>{t(data.invitationEmail.enabled?'Automatic invitation email is on.':'Automatic invitation email is off. Share new invitation links manually.')}</p>
   <dl>{statuses.map(status=><div key={status}><dt>{t(status)}</dt><dd>{data.invitationEmail?.counts[status]??0}</dd></div>)}</dl>
  </details>}
  <div className="platform-notifications-list-head"><h3>{t('Delivery history')}</h3><label>{t('Status')}<select aria-label={t('Filter notification status')} value={filter} disabled={locked} onChange={event=>{setFilter(event.target.value as DeliveryStatus|'');setPage(1);}}><option value="">{t('All statuses')}</option>{statuses.map(status=><option value={status} key={status}>{t(status)}</option>)}</select></label></div>
  {loading?<DataSkeleton rows={5}>{t('Loading notification history…')}</DataSkeleton>:data&&<>
   {data.items.length?<ol className="platform-notifications-list">{data.items.map(item=><li key={item.id}><div className="platform-notifications-row-main"><div><strong>{item.targetTenant.name}</strong><span>{t(stages[item.stage]??item.stage)}</span></div><span className={`platform-notification-badge state-${item.status.toLowerCase()}`}>{t(item.status)}</span></div><dl><div><dt>{t('Scheduled')}</dt><dd>{date(item.scheduledAt)}</dd></div><div><dt>{t('Attempts')}</dt><dd>{item.attempts}</dd></div><div><dt>{t(item.sentAt?'Delivered':'Next attempt')}</dt><dd>{date(item.sentAt??item.nextAttemptAt)}</dd></div></dl>{item.lastFailure&&<p className="platform-notification-failure">{t('Last failure')}: {t(item.lastFailure)}</p>}
    {canManage&&item.status==='FAILED'&&(retryId===item.id?<form className="platform-notifications-inline" onSubmit={event=>void submit('retry',event)}><label>{t('Retry reason')}<input required minLength={5} maxLength={1000} value={retryReason} onChange={event=>setRetryReason(event.target.value)}/></label><button type="button" disabled={busy} onClick={()=>setRetryId(null)}>{t('Cancel')}</button><button type="submit" disabled={locked||retryReason.trim().length<5}>{t('Confirm retry')}</button></form>:<button type="button" disabled={locked} onClick={()=>{setRetryId(item.id);setRetryReason('');}}><RotateCcw size={15}/>{t('Retry failed delivery')}</button>)}
   </li>)}</ol>:<div className="platform-notifications-empty"><BellRing size={24}/><strong>{t(filter?'No notifications match this filter.':'No reminders are queued or recorded yet.')}</strong>{!filter&&canManage&&<p>{t('Run a reminder scan after configuring subscription contacts.')}</p>}</div>}
   <nav className="platform-notifications-pager" aria-label={t('Notification pages')}><span>{t('Showing')} {data.items.length} / {data.total}</span><button type="button" disabled={locked||page<=1} onClick={()=>setPage(p=>p-1)}>{t('Previous')}</button><span>{page} / {Math.max(1,Math.ceil(data.total/data.limit))}</span><button type="button" disabled={locked||page>=Math.ceil(data.total/data.limit)} onClick={()=>setPage(p=>p+1)}>{t('Next')}</button></nav>
  </>}
 </section>;
}
