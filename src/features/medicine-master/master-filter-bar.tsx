'use client';

import {type KeyboardEvent} from 'react';
import {ListFilter,RotateCcw,Search} from 'lucide-react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {masterFilterDefaults,type MasterFilters} from './contract';
import './master-workspace.css';
import {MedicineVoiceSearch} from './medicine-voice-search';

const alphabet=['',...'ABCDEFGHIJKLMNOPQRSTUVWXYZ','0-9'];
const systems=[
  ['', 'All medicine systems'],['allopathic','Allopathic'],['ayurvedic','Ayurvedic'],
  ['herbal','Herbal'],['homeopathic_biochemic','Homeopathic / Biochemic'],['unani','Unani'],
] as const;
const sortOptions=[
  ['brand','Medicine name'],['generic','Generic name'],['manufacturer','Company'],
  ['strength','Strength'],['dosageForm','Dosage form'],['dar','DAR number'],
  ['medicineSystem','Medicine system'],['usageScope','Usage type'],
] as const;
type FilterKey=keyof MasterFilters;

export function MasterFilterBar({value,onChange,onApply,admin=false,compact=false,loading=false,totalItems,approximateSearch=false}:{
  value:MasterFilters;onChange:(value:MasterFilters)=>void;onApply:(value:MasterFilters)=>void;
  admin?:boolean;compact?:boolean;loading?:boolean;totalItems?:number;approximateSearch?:boolean;
}){
  const {t}=useLanguage();
  const set=(key:FilterKey,next:string)=>onChange({...value,[key]:next});
  const enter=(event:KeyboardEvent<HTMLInputElement>)=>{
    if(event.key==='Enter'){event.preventDefault();event.stopPropagation();onApply(value);}
  };
  return <div className="master-filters" data-compact={compact||undefined} role="search" aria-label={t('Medicine Master filters')}>
    <div className="master-filter-heading"><div><ListFilter size={16}/><strong>{t('Search and filters')}</strong>
      {typeof totalItems==='number'&&<span className="master-filter-count">{totalItems.toLocaleString('en-BD')} {t('matching medicines')}</span>}</div>
      <button type="button" className="master-filter-reset" onClick={()=>onApply({...masterFilterDefaults})}><RotateCcw size={14}/>{t('Clear all')}</button></div>
    <label className="master-letter-target"><span>{t('Alphabet applies to')}</span><select value={value.letterField} onChange={event=>set('letterField',event.target.value)}>
      <option value="brand">{t('Medicine name')}</option><option value="generic">{t('Generic name')}</option>
      <option value="manufacturer">{t('Company')}</option></select></label>
    <div className="master-alphabet" role="group" aria-label={t('Filter by selected field first letter')}>
      {alphabet.map(letter=><button type="button" key={letter||'all'} aria-pressed={value.letter===letter}
        onClick={()=>onApply({...value,letter})}>{letter||t('All')}</button>)}
    </div>
    <div className="master-primary-search"><label htmlFor="master-keyword">{t("Medicine / DAR / keyword")}</label><div className="master-primary-search-row"><input id="master-keyword" value={value.search} maxLength={120} onKeyDown={enter} onChange={event=>set("search",event.target.value)} placeholder={t("Search brand, generic, company, strength, DAR")}/><MedicineVoiceSearch compact disabled={loading} onText={text=>set('search',text)}/><button type="button" onClick={()=>onApply(value)} disabled={loading}><Search size={16}/>{t(loading?"Searching…":"Search")}</button></div></div>
    <div className="master-filter-grid">
      {([
        ['name','Medicine name','Brand name'],
        ['generic','Generic','Generic name'],
        ['manufacturer','Company','Manufacturer name'],
        ['strength','Strength','e.g. 500 mg'],
      ] as const).map(([key,label,placeholder])=><label key={key}><span>{t(label)}</span>
        <input value={value[key]} maxLength={120} onKeyDown={enter} onChange={event=>set(key,event.target.value)} placeholder={t(placeholder)}/></label>)}
      <label><span>{t('Medicine system')}</span><select value={value.medicineSystem} onChange={event=>set('medicineSystem',event.target.value)}>
        {systems.map(([id,label])=><option value={id} key={id||'all'}>{t(label)}</option>)}</select></label>
      <label><span>{t('Usage type')}</span><select value={value.usageScope} onChange={event=>set('usageScope',event.target.value)}>
        <option value="">{t('All usage types')}</option><option value="human">{t('Human')}</option>
        <option value="veterinary">{t('Veterinary')}</option><option value="unknown">{t('Unknown')}</option>
        <option value="unspecified">{t('Unspecified')}</option></select></label>
      <label><span>{t('Sort by')}</span><select value={value.sortBy} onChange={event=>set('sortBy',event.target.value)}>
        {sortOptions.map(([id,label])=><option key={id} value={id}>{t(label)}</option>)}</select></label>
      <label><span>{t('Order')}</span><select value={value.sortOrder} onChange={event=>set('sortOrder',event.target.value)}>
        <option value="asc">{t('A → Z / Ascending')}</option><option value="desc">{t('Z → A / Descending')}</option></select></label>
    </div>
    <details className="master-filter-more"><summary>{t('More filters: DAR, form, pack, clinical and review status')}</summary>
      <div className="master-filter-grid">
        {([
          ['dar','DAR number','Registration number'],
          ['dosageForm','Dosage form','e.g. Tablet, Syrup'],
          ['packSize','Approved pack size','e.g. 10 tablets'],
          ['clinical','Reviewed clinical keyword','Uses, warnings or side effects'],
        ] as const).map(([key,label,placeholder])=><label key={key}><span>{t(label)}</span>
          <input value={value[key]} maxLength={120} onKeyDown={enter} onChange={event=>set(key,event.target.value)} placeholder={t(placeholder)}/></label>)}
      {admin&&<>
        <label><span>{t('Publication')}</span><select value={value.publicationStatus} onChange={event=>set('publicationStatus',event.target.value)}>
          <option value="">{t('All statuses')}</option><option value="INTERNAL">{t('Internal')}</option><option value="PUBLISHED">{t('Published')}</option></select></label>
        <label><span>{t('Reuse rights')}</span><select value={value.rightsStatus} onChange={event=>set('rightsStatus',event.target.value)}>
          <option value="">{t('All statuses')}</option><option value="PENDING">{t('Pending')}</option><option value="GRANTED">{t('Granted')}</option></select></label>
        <label><span>{t('Clinical review')}</span><select value={value.clinicalReviewStatus} onChange={event=>set('clinicalReviewStatus',event.target.value)}>
          <option value="">{t('All statuses')}</option><option value="PENDING">{t('Pending')}</option><option value="APPROVED">{t('Approved')}</option></select></label>
        <label><span>{t('Reviewed pack sizes')}</span><select value={value.packs} onChange={event=>set('packs',event.target.value)}>
          <option value="">{t('All')}</option><option value="reviewed">{t('Has reviewed packs')}</option><option value="pending">{t('No reviewed packs')}</option></select></label>
      </>}
      </div>
    </details>
    {!loading&&approximateSearch&&<p role="status" className="master-notice">{t("No exact name match. Similar spellings are suggestions only; verify brand, generic, strength and form before selecting.")}</p>}
    <div className="master-filter-actions"><button type="button" onClick={()=>onApply(value)} disabled={loading} aria-busy={loading}>
      <Search size={15}/>{t(loading?'Searching…':'Apply filters')}</button></div>
  </div>;
}
