'use client';

import {useEffect,useRef,useState} from 'react';
import {BadgeCheck,ClipboardCheck,ExternalLink,Pill,ShieldAlert,X} from 'lucide-react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {canShowReviewedClinical,validIngredientReference,validManufacturerReference,type MasterRecord} from './contract';

const display=(value:string|null|undefined)=>value?.trim()||'—';

function dgdaPriceUrl(source:string|null|undefined){
  const candidate=source?.split(' | ',1)[0]?.trim();
  if(!candidate)return null;
  try{
    const url=new URL(candidate);
    if(url.origin==='http://180.211.137.202:9310'&&url.pathname==='/Allopathic/'&&url.search.startsWith('?Medicine_Price_Detail/'))return url.href;
  }catch{
    return null;
  }
  return null;
}


/** Native modal dialog keeps details visible above the table and traps keyboard focus. */
export function MasterRecordDialog({record,onClose,onOpenReview}:{record:MasterRecord;onClose:()=>void;onOpenReview?:()=>void}){
  const {t}=useLanguage();
  const ref=useRef<HTMLDialogElement|null>(null);
  const [clinicalLanguage,setClinicalLanguage]=useState<'bn'|'en'>('bn');

  useEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    const trigger=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const previousOverflow=document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow='hidden';
    return ()=>{
      document.body.style.overflow=previousOverflow;
      if(dialog.open)dialog.close();
      if(trigger?.isConnected)trigger.focus();
    };
  },[]);

  const clinicalApproved=canShowReviewedClinical(record);
  const manufacturer=validManufacturerReference(record.manufacturerReference)?record.manufacturerReference:null;
  const ingredient=validIngredientReference(record.ingredientReference)&&record.ingredientReference.genericName===record.genericName&&record.usageScope==='human'&&record.medicineSystem==='allopathic'?record.ingredientReference:null;
  const referencePrices=record.reviewedReferencePrices??[];
  const historicalPrices=record.historicalReferencePrices??[];
  const officialRegistration=record.registrationSnapshot;
  return <dialog ref={ref} className="master-details-dialog" aria-labelledby="master-details-title"
    aria-describedby="master-details-summary" onCancel={event=>{event.preventDefault();onClose();}}
    onClick={event=>{
      if(event.target!==event.currentTarget)return;
      const bounds=event.currentTarget.getBoundingClientRect();
      if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)onClose();
    }}>
    <header className="master-details-header">
      <div>
        <span className="master-eyebrow">{t('Medicine Master details')}</span>
        <h2 id="master-details-title"><Pill size={21} aria-hidden="true"/> {record.brandName} {display(record.strength)}</h2>
        {record.localizedNames?.brandName&&<p lang="bn">{record.localizedNames.brandName} {record.localizedNames.strength??""}</p>}
        <p id="master-details-summary">{display(record.genericName)} · {record.manufacturer}</p>
      </div>
      <button type="button" className="master-details-close" aria-label={t('Close medicine details')} onClick={onClose}>
        <X size={19} aria-hidden="true"/>
      </button>
    </header>
    <div className="master-details-content">
      <dl className="master-details-grid">
        <div><dt>{t('Medicine name')}</dt><dd>{record.brandName}{record.localizedNames?.brandName&&<div lang="bn">{record.localizedNames.brandName}</div>}</dd></div>
        <div><dt>{t('Generic')}</dt><dd>{display(record.genericName)}{record.localizedNames?.genericName&&<div lang="bn">{record.localizedNames.genericName}</div>}</dd></div>
        <div><dt>{t('Company')}</dt><dd>{record.manufacturer}{record.localizedNames?.manufacturer&&<div lang="bn">{record.localizedNames.manufacturer}</div>}</dd></div>
        <div><dt>{t('Strength')}</dt><dd>{display(record.strength)}{record.localizedNames?.strength&&<div lang="bn">{record.localizedNames.strength}</div>}</dd></div>
        <div><dt>{t('Dosage form')}</dt><dd>{display(record.dosageForm)}{record.localizedNames?.dosageForm&&<div lang="bn">{record.localizedNames.dosageForm}</div>}</dd></div>
        <div><dt>{t('DAR / registration')}</dt><dd>{display(record.sourceDar)}</dd></div>
        <div><dt>{t('Medicine system')}</dt><dd>{record.medicineSystem}</dd></div>
        <div><dt>{t('Usage scope')}</dt><dd>{record.usageScope}</dd></div>
      </dl>

      <section className="master-details-section" aria-label={t('Pack size and price')}>
        <h3>{t('Pack size & reference price')}</h3>
        {manufacturer?.packDescription&&<p className="master-source-line"><strong>{t('Manufacturer pack')}:</strong> {manufacturer.packDescription} <small>· {manufacturer.sourceName}</small></p>}
        {record.approvedPackSizes.length?<ul className="master-details-packs">{record.approvedPackSizes.map((size,index)=><li key={`${size}-${index}`}>{size}</li>)}</ul>
          :!manufacturer?.packDescription?<p className="master-muted">{t('No verified pack sizes yet.')}</p>:null}
        <p className="master-details-footnote">{t('Reviewed reference prices and historical observations are for comparison only. Purchase cost, selling price and POS MRP are set by the shop.')}</p>
        <div className="master-price-cards">{(['UNIT','PACK'] as const).map(basis=>{
          const entries=referencePrices.filter(p=>p.priceBasis===basis);
          return <div className="master-price-card" key={basis}><h4>{t(basis==='UNIT'?'Unit price':'Pack price')}</h4>{entries.length?entries.map(p=>{const source=dgdaPriceUrl(p.observationSource);return <div key={p.evidenceId} className="master-price-entry"><strong>৳{Number(p.amountBdt).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong><small>{p.packDescription}</small><small>{p.sourceType==='DGDA_PRICE_OBSERVATION'?t('Observed'):t('Effective')}: {p.observedDate??p.effectiveDate}</small>{p.sourceType==='DGDA_PRICE_OBSERVATION'&&<small>{t('Historical observation, not certified MRP')}</small>}{source&&<a href={source} target="_blank" rel="noopener noreferrer">{t('View original source')} <ExternalLink size={14} aria-hidden="true"/></a>}</div>}):<p className="master-muted">{t('No source-supported price available.')}</p>}</div>;
        })}</div>
        {historicalPrices.length>0&&<><h4>{t('Historical price observations — unknown unit/pack')}</h4>
        <p className="master-details-warning"><ShieldAlert size={17} aria-hidden="true"/>{t('Historical amount only. Do not use it as a unit price, pack price, current MRP or purchase/sale price.')}</p>
        {historicalPrices.length?<div className="master-reference-table-wrap"><table className="master-reference-table">
          <thead><tr><th>{t('Historical amount')}</th><th>{t('Observed')}</th><th>{t('Source & review')}</th></tr></thead>
          <tbody>{historicalPrices.map(p=><tr key={p.evidenceId}><td><strong>৳{Number(p.amountBdt).toFixed(2)}</strong><small>{t('Unit/pack unknown · Not MRP')}</small></td><td>{p.observedDate}</td><td>{p.observationSource}<small>{t('Reviewed historical reference')}: {new Date(p.reviewedAt).toLocaleDateString('en-BD')}</small></td></tr>)}</tbody>
        </table></div>:null}</>}
        <p className="master-source-line"><a href="https://www.dgdagov.info/index.php/search-price" target="_blank" rel="noopener noreferrer">{t('Look up original DGDA price source')} <ExternalLink size={14} aria-hidden="true"/></a><small> · {t('Search by product and DAR; this link does not confirm a price.')}</small></p>
        {onOpenReview&&<button type="button" className="master-review-cta" onClick={onOpenReview}><ClipboardCheck size={16}/>{t('Manage price sources')}</button>}
      </section>

      <section className="master-details-section" aria-label={t('Registration verification')}>
        <h3><BadgeCheck size={18} aria-hidden="true"/> {t('DGDA / DGHS registration')}</h3>
        {officialRegistration?.state==='CONFIRMED'?<div className="master-registration-confirmed">
          <span className="master-pill" data-status="confirmed">{t('Exact registry match confirmed')}</span>
          <p><strong>{t('Registry code')}:</strong> <code>{officialRegistration.code}</code></p>
          <p><strong>{t('Official display')}:</strong> {display(officialRegistration.display)}</p>
          <small>{t('Checked')}: {new Date(officialRegistration.checkedAt).toLocaleDateString('en-BD')} · {t('DGHS maintained registry')}</small>
        </div>:<p className="master-details-warning"><ShieldAlert size={17} aria-hidden="true"/>
          {t('No confirmed official registry match is available. The DAR shown above is an unverified reference, not proof of current registration.')}</p>}
      </section>

      <section className="master-details-section" aria-label={t('Clinical information')}>
        <div className="master-clinical-heading"><h3>{t('Clinical information')}</h3>{(manufacturer||ingredient)&&<div role="group" aria-label="Clinical reference language" className="master-clinical-language"><button type="button" aria-pressed={clinicalLanguage==='bn'} onClick={()=>setClinicalLanguage('bn')}>বাংলা</button><button type="button" aria-pressed={clinicalLanguage==='en'} onClick={()=>setClinicalLanguage('en')}>English</button></div>}</div>
        {manufacturer&&<><p className="master-muted">{clinicalLanguage==='bn'?'প্রস্তুতকারকের পণ্য তথ্যের সংক্ষিপ্তসার। সম্পূর্ণ নির্দেশিকা নিচের মূল উৎসে দেখুন।':'Summary of manufacturer product information. Consult the original source below for the complete instructions.'}</p><div className="master-clinical" lang={clinicalLanguage}>{manufacturer.sections.map(section=><div key={section.key}><h4>{({uses:['ব্যবহার','Indications & uses'],dosage:['মাত্রা ও সেবনবিধি','Dosage & administration'],sideEffects:['পার্শ্বপ্রতিক্রিয়া','Side effects'],warnings:['সতর্কতা','Precautions & warnings'],contraindications:['প্রতিনির্দেশনা','Contraindications'],interactions:['ওষুধের পারস্পরিক ক্রিয়া','Drug interactions']} as Record<string,string[]>)[section.key]?.[clinicalLanguage==='bn'?0:1]??section.key}</h4><p>{section[clinicalLanguage]}</p></div>)}</div></>}
        {!manufacturer&&ingredient&&<div className="master-clinical" lang={clinicalLanguage}><h4>{clinicalLanguage==='bn'?'সক্রিয় উপাদানের সাধারণ তথ্য':'General active-ingredient information'}</h4><p>{ingredient.summary[clinicalLanguage]}</p><p className="master-details-footnote">{clinicalLanguage==='bn'?'এটি স্থানীয় ব্র্যান্ড বা ফর্মুলেশনের যাচাইকৃত নির্দেশিকা নয়। মাত্রা, নিষেধাজ্ঞা ও অন্যান্য সতর্কতার জন্য মূল রেফারেন্স এবং স্থানীয় প্রস্তুতকারকের নির্দেশিকা দেখুন।':'This is an ingredient-level reference, not a verified local brand or formulation label. Consult the original reference and local product labeling for dosing, contraindications and warnings.'}</p></div>}
        {clinicalApproved&&<div className="master-clinical"><h4>{t('Professionally reviewed clinical profile')}</h4>{Object.entries(record.reviewedClinical??{}).map(([name,value])=>typeof value==='string'&&value?<div key={name}><h4>{t(name)}</h4><p>{value}</p></div>:null)}</div>}
        {!manufacturer&&!ingredient&&!clinicalApproved&&<p className="master-muted">{t('No product-specific clinical reference available for this medicine.')}</p>}
        {(manufacturer||ingredient||clinicalApproved)&&<p className="master-details-footnote">{t('Reference information only; not a substitute for professional medical advice. Missing sections do not imply absence of risk.')}</p>}
        {manufacturer&&<div className="master-source-card"><strong>{manufacturer.sourceName}</strong><p>{t('Manufacturer product information')} · {record.brandName} {display(record.strength)} · {display(record.dosageForm)}</p><small>{t('Source inspected')}: {manufacturer.checkedDate} · {t('Not a clinical approval')}</small><a href={manufacturer.url} target="_blank" rel="noopener noreferrer">{t('View original source')} <ExternalLink size={14} aria-hidden="true"/></a></div>}
        {ingredient&&<div className="master-source-card"><strong>{ingredient.sourceName}</strong><p>{ingredient.genericName} · {t('General ingredient reference (not local brand verification)')}</p><small>{t('Source inspected')}: {ingredient.checkedDate}</small><a href={ingredient.url} target="_blank" rel="noopener noreferrer">{t('View original source')} <ExternalLink size={14} aria-hidden="true"/></a></div>}
      </section>
      <section className="master-details-section" aria-label={t('References and sources')}>
        <h3>{t('References & sources')}</h3>
        {officialRegistration&&<p className="master-source-line"><strong>{t('Registry')}:</strong> {officialRegistration.sourceSystem} · {officialRegistration.code}</p>}
        {referencePrices.map(p=><p className="master-source-line" key={p.evidenceId}><strong>{p.packDescription}:</strong> {p.sourceType.replaceAll('_',' ')} · {p.observedDate??p.effectiveDate}{p.observationSource&&<small> · {p.observationSource}</small>}</p>)}
        {historicalPrices.map(p=><p className="master-source-line" key={p.evidenceId}><strong>{t('Historical observation')}:</strong> {p.observationSource} · {p.observedDate}</p>)}
        {!manufacturer&&!ingredient&&!officialRegistration&&!referencePrices.length&&!historicalPrices.length&&<p className="master-muted">{t('No source reference available yet.')}</p>}
      </section>
    </div>
  </dialog>;
}
