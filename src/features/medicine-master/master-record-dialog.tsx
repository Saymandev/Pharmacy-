'use client';

import {useEffect,useRef} from 'react';
import {BadgeCheck,ClipboardCheck,ShieldAlert,X} from 'lucide-react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {canShowReviewedClinical,type MasterRecord} from './contract';

const display=(value:string|null|undefined)=>value?.trim()||'—';

/** Native modal dialog keeps details visible above the table and traps keyboard focus. */
export function MasterRecordDialog({record,onClose,onOpenReview}:{record:MasterRecord;onClose:()=>void;onOpenReview?:()=>void}){
  const {t}=useLanguage();
  const ref=useRef<HTMLDialogElement|null>(null);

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
        <h2 id="master-details-title">{record.brandName}</h2>
        <p id="master-details-summary">{display(record.genericName)} · {display(record.strength)}</p>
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

      <section className="master-details-section" aria-label={t('Review status')}>
        <h3>{t('Review status')}</h3>
        <div className="master-details-status">
          <div><small>{t('Publication')}</small><span className="master-pill" data-status={record.publicationStatus.toLowerCase()}>{record.publicationStatus}</span></div>
          <div><small>{t('Rights')}</small><span className="master-pill" data-status={record.rightsStatus.toLowerCase()}>{record.rightsStatus}</span></div>
          <div><small>{t('Clinical')}</small><span className="master-pill" data-status={record.clinicalReviewStatus.toLowerCase()}>{record.clinicalReviewStatus}</span></div>
        </div>
        {!clinicalApproved&&<p className="master-details-warning"><ShieldAlert size={17} aria-hidden="true"/>
          {t('This is an internal reference record. Clinical content has not been approved for patient-facing use.')}</p>}
      </section>

      <section className="master-details-section" aria-label={t('Pack size and price')}>
        <h3>{t('Pack size & reference price')}</h3>
        {record.approvedPackSizes.length?<ul className="master-details-packs">{record.approvedPackSizes.map((size,index)=><li key={`${size}-${index}`}>{size}</li>)}</ul>
          :<p className="master-muted">{t('No verified pack sizes yet.')}</p>}
        <p className="master-details-footnote">{t('Reviewed reference prices and historical observations are for comparison only. Purchase cost, selling price and POS MRP are set by the shop.')}</p>
        {referencePrices.length?<div className="master-reference-table-wrap"><table className="master-reference-table">
          <thead><tr><th>{t('Price')}</th><th>{t('Unit / pack')}</th><th>{t('Source date')}</th><th>{t('Source')}</th></tr></thead>
          <tbody>{referencePrices.map(p=><tr key={p.evidenceId}><td><strong>৳{Number(p.amountBdt).toLocaleString('en-BD',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></td>
            <td>{p.packDescription}<small>{p.priceBasis}</small></td><td>{p.sourceType==='DGDA_PRICE_OBSERVATION'?`${t('Observed')}: ${p.observedDate}`:`${t('Effective')}: ${p.effectiveDate}`}</td><td>{p.sourceType.replaceAll('_',' ')}{p.sourceType==='DGDA_PRICE_OBSERVATION'&&<small>{t('Historical observation, not certified MRP')}</small>}{p.observationSource&&<small>{p.observationSource}</small>}<small>{t('Reviewed')}: {new Date(p.reviewedAt).toLocaleDateString('en-BD')}</small></td></tr>)}</tbody>
        </table></div>:<p className="master-muted">{t('No accepted reference prices are available yet.')}</p>}
        <h4>{t('Historical price observations — unknown unit/pack')}</h4>
        <p className="master-details-warning"><ShieldAlert size={17} aria-hidden="true"/>{t('Historical amount only. Do not use it as a unit price, pack price, current MRP or purchase/sale price.')}</p>
        {historicalPrices.length?<div className="master-reference-table-wrap"><table className="master-reference-table">
          <thead><tr><th>{t('Historical amount')}</th><th>{t('Observed')}</th><th>{t('Source & review')}</th></tr></thead>
          <tbody>{historicalPrices.map(p=><tr key={p.evidenceId}><td><strong>৳{Number(p.amountBdt).toFixed(2)}</strong><small>{t('Unit/pack unknown · Not MRP')}</small></td><td>{p.observedDate}</td><td>{p.observationSource}<small>{t('Reviewed historical reference')}: {new Date(p.reviewedAt).toLocaleDateString('en-BD')}</small></td></tr>)}</tbody>
        </table></div>:<p className="master-muted">{t('No published historical amount is available.')}</p>}
        {onOpenReview&&<button type="button" className="master-review-cta" onClick={onOpenReview}><ClipboardCheck size={16}/>{t('Open source & price review queue')}</button>}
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
        <h3>{t('Clinical information')}</h3>
        <div className="master-clinical-levels">
          <div><strong>{t('Level 2 — Clinical Source Verification')}</strong><span className="master-pill" data-status="pending">{t('Source review required')}</span></div>
        </div>
        <p className="master-details-footnote">{t('FDA/DailyMed source matching does not confirm Bangladesh-specific clinical applicability. Unreviewed clinical content remains unavailable.')}</p>
        {clinicalApproved?<div className="master-clinical">{Object.entries(record.reviewedClinical??{}).map(([name,value])=>value?<div key={name}><h4>{t(name)}</h4><p>{value}</p></div>:null)}</div>
          :<p className="master-muted">{t('Uses, dosage, side effects, warnings and contraindications will appear after clinical review.')}</p>}
      </section>

      <section className="master-details-section" aria-label={t('Sources and review')}>
        <h3>{t('Sources & review')}</h3>
        <p className="master-details-footnote">{t('Clinical approval and source-price verification are separate. Pending clinical drafts are not displayed to shops.')}</p>
        {officialRegistration&&<p className="master-source-line"><strong>{t('Registry')}:</strong> {officialRegistration.sourceSystem}</p>}
        {referencePrices.map(p=><p className="master-source-line" key={p.evidenceId}>
          <strong>{p.packDescription}:</strong> {p.sourceType.replaceAll('_',' ')} · {p.observedDate??p.effectiveDate}
        </p>)}
        {!officialRegistration&&referencePrices.length===0&&historicalPrices.length===0&&<p className="master-muted">{t('No reviewed source evidence available yet.')}</p>}
      </section>
    </div>
  </dialog>;
}
