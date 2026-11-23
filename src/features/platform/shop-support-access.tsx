"use client";

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { sessionBoundary } from '@/lib/api/session-boundary';
import { useLanguage } from '@/lib/i18n/language-provider';
import { createCommercialClient } from './commercial-client';

type Grant = { id: string; expiresAt: string; status: 'ACTIVE' | 'REVOKED' | 'EXPIRED' };
type Diagnostics = { activeBranches: number; inactiveBranches: number; isolationReady: boolean };

export function ShopSupportAccess({target, canManage}: {target: string; canManage: boolean}) {
  const {t, language} = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const busyRef = useRef(false);
  const [grant, setGrant] = useState<Grant | null>();
  const [diagnostics, setDiagnostics] = useState<Diagnostics>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState(30);
  const [saveKey, setSaveKey] = useState('');
  const [action, setAction] = useState<'grant' | 'revoke'>('grant');
  const active = grant?.status === 'ACTIVE';
  const base = `shops/${encodeURIComponent(target)}/support-access`;

  useEffect(() => {
    const client = createCommercialClient(sessionBoundary.capture().signal);
    let active = true;
    void client.request<{grant: Grant | null}>(base).then(data => {
      if (active) setGrant(data.grant);
    }).catch(() => {
      if (active) {
        setGrant(null);
        setError('Could not load support access.');
      }
    });
    return () => { active = false; client.dispose(); };
  }, [base, revision]);

  useEffect(() => {
    if (grant?.status !== 'ACTIVE') return;
    const timeout = window.setTimeout(() => {
      setDiagnostics(undefined);
      setGrant({...grant, status:'EXPIRED'});
    }, Math.max(0, Date.parse(grant.expiresAt) - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [grant]);

  async function viewDiagnostics() {
    if (!grant || !active || busyRef.current) return;
    busyRef.current = true;
    setBusy(true); setError(''); setDiagnostics(undefined);
    const client = createCommercialClient(sessionBoundary.capture().signal);
    try {
      const result = await client.request<Diagnostics>(`${base}/${encodeURIComponent(grant.id)}/diagnostics`);
      if (Date.parse(grant.expiresAt) > Date.now()) setDiagnostics(result);
    } catch {
      setError('Support diagnostics are unavailable. Recheck access.');
      setRevision(value => value + 1);
    } finally {
      client.dispose(); busyRef.current = false; setBusy(false);
    }
  }

  function open(nextAction: 'grant' | 'revoke') {
    setAction(nextAction); setReason(''); setError(''); setSaveKey(crypto.randomUUID());
    dialog.current?.showModal();
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!canManage || reason.trim().length < 5 || busyRef.current || (action === 'revoke' && !grant)) return;
    busyRef.current = true;
    setBusy(true); setError('');
    const client = createCommercialClient(sessionBoundary.capture().signal);
    try {
      const data = await client.request<{grant:Grant}>(`${base}/${action}`, 'POST',
        action === 'grant' ? {minutes, reason:reason.trim()} : {grantId:grant?.id, reason:reason.trim()}, saveKey);
      setGrant(data.grant); setDiagnostics(undefined);
      dialog.current?.close();
    } catch {
      setError('Could not confirm the support change. Retry with the same details.');
    } finally {
      client.dispose(); busyRef.current = false; setBusy(false);
    }
  }

  const actionLabel = action === 'grant' ? 'Start support access' : 'Revoke support access';
  return (
    <section className="platform-access-card" aria-label={t('Support access')}>
      <h3>{t('Support access')}</h3>
      <p>{t('Read-only setup diagnostics for this shop.')}</p>
      {!active && grant !== undefined && !error && <p>{t(grant ? grant.status : 'No support access is active.')}</p>}
      {grant === undefined && <p role="status">{t('Loading…')}</p>}
      {active && <p>{t('Expires')}{' '}{new Date(grant.expiresAt).toLocaleString(language === 'bn' ? 'bn-BD' : 'en-BD',{timeZone:'Asia/Dhaka'})}</p>}
      {error && <p role="alert">{t(error)}</p>}
      <div className="platform-operator-actions">
        {active && <button disabled={busy} onClick={() => void viewDiagnostics()}>{t('View setup diagnostics')}</button>}
        {canManage && grant !== undefined && <button type="button" className={active ? undefined : 'shops-primary-action'} disabled={busy}
          onClick={() => open(active ? 'revoke' : 'grant')}>{t(active ? 'Revoke support access' : 'Start support access')}</button>}
        <button type="button" disabled={busy} onClick={() => {setError('');setGrant(undefined);setDiagnostics(undefined);setRevision(value=>value+1);}}>{t('Recheck access')}</button>
      </div>
      {active && diagnostics && <dl className="shops-detail-meta">
        <div><dt>{t('Active branches')}</dt><dd>{diagnostics.activeBranches}</dd></div>
        <div><dt>{t('Inactive branches')}</dt><dd>{diagnostics.inactiveBranches}</dd></div>
        <div><dt>{t('Isolation readiness')}</dt><dd>{t(diagnostics.isolationReady ? 'Ready' : 'Not ready')}</dd></div>
      </dl>}
      <dialog ref={dialog} aria-labelledby="support-access-title" onCancel={event=>{if(busy) event.preventDefault();}}>
        <form onSubmit={event=>void save(event)}>
          <h3 id="support-access-title">{t(actionLabel)}</h3>
          {action === 'grant' && <label>{t('Duration in minutes')}
            <select value={minutes} disabled={busy} onChange={event=>{setMinutes(Number(event.target.value));setSaveKey(crypto.randomUUID());}}>
              {[15,30,60,120].map(duration=><option key={duration} value={duration}>{duration}</option>)}
            </select></label>}
          <label>{t('Reason')}<textarea required minLength={5} maxLength={1000}
            value={reason} disabled={busy} onChange={event=>{setReason(event.target.value);setSaveKey(crypto.randomUUID());}} /></label>
          {error && <p role="alert">{t(error)}</p>}
          <div className="platform-operator-actions">
            <button type="button" disabled={busy} onClick={()=>dialog.current?.close()}>{t('Cancel')}</button>
            <button type="submit" disabled={busy || !canManage || reason.trim().length<5}>{t(actionLabel)}</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
