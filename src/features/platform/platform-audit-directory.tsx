"use client";
import {useEffect,useId,useRef,useState,type FormEvent} from 'react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import { ActionMenu } from '@/components/ui/action-menu';
import { FilterPopover } from '@/components/ui/filter-popover';
import { Select } from '@/components/ui/select';
import { Filter, RefreshCw } from 'lucide-react';
import {DataSkeleton} from '@/components/ui/skeleton';
import {createPlatformClient} from './platform-client';
import {validPlatformAudit,validPlatformPage,type PlatformAudit,type PlatformPage} from './platform-policy';
import './platform-audit-directory.css';

const actions = {
 SUSPEND: 'Shop suspended', RESUME: 'Shop resumed', ONBOARD: 'Shop added',
 OWNER_INVITE: 'Owner invitation created', OWNER_INVITE_REVOKE: 'Owner invitation revoked',
 PROVISION: 'Shop provisioned', ACTIVATE: 'Shop activated',
} satisfies Record<PlatformAudit['action'],string>;
const initial = { target:'',action:'',from:'',through:'' };

export function PlatformAuditDirectory({canOpenShop,onOpenShop}:{canOpenShop:boolean;onOpenShop:(id:string)=>void}){
 const {t,language}=useLanguage();
 const [filters,setFilters]=useState(initial),[draft,setDraft]=useState(initial),[page,setPage]=useState(1),[revision,setRevision]=useState(0);
 const [filtersOpen,setFiltersOpen]=useState(false);
 const filterButton=useRef<HTMLButtonElement>(null),filterId=useId();
 const {target,action,from,through}=filters;
 const activeFilters=Object.values(filters).filter(Boolean).length;
 const [data,setData]=useState<PlatformPage<PlatformAudit>|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let active=true;const client=createPlatformClient(sessionBoundary.capture().signal);
  queueMicrotask(()=>{if(!active)return;setLoading(true);setData(null);setError('');
   void client.auditDirectory(page,target,{...(action?{action}:{}),...(from?{from}:{}),...(through?{through}:{})}).then(value=>{
    if(!active)return;
    if(!validPlatformPage(value,page,(row):row is PlatformAudit=>validPlatformAudit(row,target||undefined)))throw new Error('Platform audit directory could not be verified.');
    const last=Math.max(1,value.pagination.totalPages);
    if(page>last)setPage(last);else setData(value);
   }).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Platform audit directory could not be loaded.');}).finally(()=>{if(active)setLoading(false);});
  });return()=>{active=false;client.dispose();};
 },[page,target,action,from,through,revision]);
 function closeFilters(){setFiltersOpen(false);filterButton.current?.focus({preventScroll:true});}
 function apply(event:FormEvent){
  event.preventDefault();
  setPage(1);setFilters({...draft,target:draft.target.trim()});closeFilters();
 }
 return <section className="platform-audit-directory" aria-label={t('Platform audit directory')}>
  <div className="platform-section-heading audit-heading">
    <h2>{t('All-shop security activity')}</h2>
    <div className="platform-audit-filter">
      <button type="button" ref={filterButton} aria-expanded={filtersOpen} aria-controls={filtersOpen?filterId:undefined} onClick={()=>{
        if(filtersOpen)closeFilters();else{setDraft(filters);setFiltersOpen(true);}
      }}><Filter size={16}/>{t('Filters')}{activeFilters>0&&<span>{activeFilters}</span>}</button>
      {activeFilters>0&&<button type="button" onClick={()=>{setFilters(initial);setPage(1);}}>{t('Clear filters')}</button>}
      <ActionMenu label={t('Directory actions')} items={[{label:t('Refresh audit'),icon:RefreshCw,disabled:loading,onSelect:()=>setRevision(value=>value+1)}]}/>
    </div>
  </div>
  {filtersOpen&&<FilterPopover id={filterId} anchorRef={filterButton} width={340} className="shops-filter-popup" onClose={closeFilters}>
    <form onSubmit={apply}>
      <label>{t('Filter by exact shop ID')}<input aria-label={t('Filter by exact shop ID')} value={draft.target} maxLength={128} pattern="[A-Za-z0-9][A-Za-z0-9_\x2d]{0,127}" onChange={e=>setDraft(value=>({...value,target:e.target.value}))}/></label>
      <label>{t('Event type')}<Select aria-label={t('Event type')} value={draft.action} onChange={event=>setDraft(value=>({...value,action:event.target.value}))}>
        <option value="">{t('All events')}</option>
        {Object.entries(actions).map(([key,label])=><option value={key} key={key}>{t(label)}</option>)}
      </Select></label>
      <label>{t('From date')}<input type="date" aria-label={t('From date')} value={draft.from} max={draft.through||undefined} onChange={event=>setDraft(value=>({...value,from:event.target.value}))}/></label>
      <label>{t('Through date')}<input type="date" aria-label={t('Through date')} value={draft.through} min={draft.from||undefined} onChange={event=>setDraft(value=>({...value,through:event.target.value}))}/></label>
      <footer><button className="shops-primary-action" type="submit">{t('Apply filters')}</button></footer>
    </form>
  </FilterPopover>}
  {target&&<p className="platform-audit-target">{t('Showing shop ID')}: <code>{target}</code></p>}
  {error&&<p role="alert">{t(error)}</p>}
  {loading?<DataSkeleton rows={5}>{t('Loading security activity…')}</DataSkeleton>:data&&<><p>{t('Audit events')}: {data.pagination.totalItems}</p><ol className="platform-audit-directory-list">{data.data.map(row=><li key={row.id}>
   <div><strong>{t(actions[row.action])}</strong><time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleString(language==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka'})}</time></div>
   <p>{row.reason}</p><dl><div><dt>{t('Shop ID')}</dt><dd><code>{row.targetTenantId}</code></dd></div><div><dt>{t('Operator ID')}</dt><dd><code>{row.operatorId}</code></dd></div><div><dt>{t('Status change')}</dt><dd>{t(row.beforeStatus)} → {t(row.afterStatus)}</dd></div></dl>
   {canOpenShop&&<button type="button" onClick={()=>onOpenShop(row.targetTenantId)}>{t('Open shop')}</button>}
  </li>)}</ol>{!data.data.length&&<p>{t('No security activity matches this filter.')}</p>}{data.pagination.totalPages>1&&<nav aria-label={t('Audit pages')}><button type="button" disabled={!data.pagination.hasPreviousPage} onClick={()=>setPage(p=>p-1)}>{t('Previous')}</button><span>{page} / {Math.max(1,data.pagination.totalPages)}</span><button type="button" disabled={!data.pagination.hasNextPage} onClick={()=>setPage(p=>p+1)}>{t('Next')}</button></nav>}</>}
 </section>;
}
