'use client';

import {useEffect,useRef} from 'react';
import {ShieldAlert,X} from 'lucide-react';
import {useLanguage} from '@/lib/i18n/language-provider';
import {canShowReviewedClinical,type MasterRecord} from './contract';

const display=(value:string|null|undefined)=>value?.trim()||'—';

/** Native modal dialog keeps details visible above the table and traps keyboard focus. */
export function MasterRecordDialog({record,onClose}:{record:MasterRecord;onClose:()=>void}){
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
        <div><dt>{t('Medicine name')}</dt><dd>{record.brandName}</dd></div>
        <div><dt>{t('Generic')}</dt><dd>{display(record.genericName)}</dd></div>
        <div><dt>{t('Company')}</dt><dd>{record.manufacturer}</dd></div>
        <div><dt>{t('Strength')}</dt><dd>{display(record.strength)}</dd></div>
        <div><dt>{t('Dosage form')}</dt><dd>{display(record.dosageForm)}</dd></div>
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

      <section className="master-details-section" aria-label={t('Pack sizes')}>
        <h3>{t('Approved pack sizes')}</h3>
        {record.approvedPackSizes.length?<ul className="master-details-packs">{record.approvedPackSizes.map((size,index)=><li key={`${size}-${index}`}>{size}</li>)}</ul>
          :<p className="master-muted">{t('No verified pack sizes yet.')}</p>}
      </section>

      <section className="master-details-section" aria-label={t('Clinical information')}>
        <h3>{t('Clinical information')}</h3>
        {clinicalApproved?<div className="master-clinical">{Object.entries(record.reviewedClinical??{}).map(([name,value])=>value?<div key={name}><h4>{t(name)}</h4><p>{value}</p></div>:null)}</div>
          :<p className="master-muted">{t('Uses, dosage, side effects, warnings and contraindications will appear after clinical review.')}</p>}
      </section>
    </div>
  </dialog>;
}
