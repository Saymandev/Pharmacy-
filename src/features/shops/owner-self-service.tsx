'use client';

import {useEffect, useRef, useState, type FormEvent} from 'react';
import Link from 'next/link';
import {OwnerTransferRegistration} from './owner-transfer-registration';
import {useAuth} from '@/components/providers/auth-provider';
import {useLanguage} from '@/lib/i18n/language-provider';
import {sessionBoundary} from '@/lib/api/session-boundary';
import '../platform/platform.css';
import '../platform/owner-invitations.css';
import './owner-self-service.css';

type Receipt = {
  requestId: string;
  tenantId: string;
  shopName: string;
  registrationPending?: boolean;
  recipientEmail: string;
  expiresAt: string;
  acceptedAt: string | null;
  cancelledAt: string | null;
  executedAt: string | null;
  viewer: 'ISSUER' | 'RECIPIENT';
  expired: boolean;
};

async function transfer(tenantId: string, requestId: string, body: object): Promise<Receipt> {
  const response = await fetch(`/api/backend/owner-self-service/${tenantId}/${requestId}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: sessionBoundary.capture().signal,
  });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message ?? 'Transfer unavailable.');
  if (result.data?.tenantId !== tenantId || result.data?.requestId !== requestId ||
      !['ISSUER', 'RECIPIENT'].includes(result.data.viewer)) {
    throw new Error('Transfer response could not be verified.');
  }
  return {...result.data, expired: Date.parse(result.data.expiresAt) <= Date.now()};
}

export function OwnerSelfService({tenantId, initialRequest}: {tenantId: string; initialRequest: string | null}) {
  const {status, user, login} = useAuth();
  const {t} = useLanguage();
  const [registering,setRegistering]=useState(false);
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [receipt, setReceipt] = useState<{userId: string; value: Receipt} | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const request = useRef(initialRequest);
  const running = useRef(false);
  const href = (id: string) => `/owner-self-service?shop=${tenantId}&request=${id}`;

  useEffect(() => {
    if (!user || !initialRequest) return;
    let active = true;
    void transfer(tenantId, initialRequest, {action: 'status'}).then(value => {
      if (active) {
        setReceipt({userId: user.id, value});
      }
    }).catch(cause => {if (active) setError(cause.message);});
    return () => {active = false;};
  }, [tenantId, initialRequest, user]);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {await login(identity.trim(), password);}
    catch {setError('Sign-in failed. Check your account details.');}
    finally {setPassword(''); setBusy(false); running.current = false;}
  }

  async function send(action: 'issue' | 'accept' | 'cancel' | 'confirm' | 'status') {
    if (running.current || !user) return;
    running.current = true;
    setBusy(true);
    setError('');
    request.current ??= crypto.randomUUID();
    const id = request.current;
    const body = action === 'issue' ? {action, email: email.trim()}
      : action === 'accept' ? {action, consent: true}
      : action === 'confirm' ? {action, confirm: true, currentPassword: password}
      : {action};
    if (action === 'confirm') setPassword('');
    try {
      const value = await transfer(tenantId, id, body);
      setReceipt({userId: user.id, value});
      setConfirmed(false);
      if (action === 'issue') history.replaceState(history.state, '', href(id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Transfer unavailable.');
    } finally {
      setBusy(false);
      running.current = false;
    }
  }

  const value = user && receipt?.userId === user.id ? receipt.value : null;
  const state = !value ? null : value.executedAt ? 'Transfer complete'
    : value.cancelledAt ? 'Transfer cancelled' : value.expired ? 'Invitation expired'
    : value.acceptedAt ? 'Recipient accepted' : 'Awaiting recipient consent';

  return <main className="platform-panel owner-transfer-page">
    <header className="platform-top"><h1>{t('Shop ownership transfer')}</h1><Link href="/shops">{t('Shops')}</Link></header>
    <section className="owner-consent">
      {error && <p role="alert">{t(error)}</p>}
      {status === 'checking' ? <p role="status">{t('Checking your session…')}</p>
        : !user && registering && initialRequest ? <OwnerTransferRegistration tenantId={tenantId} requestId={initialRequest} onSignIn={()=>setRegistering(false)}/>
        : !user ? <form onSubmit={signIn}>
          <h2>{t('Sign in to review owner change')}</h2>
          <fieldset disabled={busy}>
            <label>{t('Username or email')}<input autoComplete="username" required value={identity} onChange={e => setIdentity(e.target.value)}/></label>
            <label>{t('Password')}<input autoComplete="current-password" type="password" required value={password} onChange={e => setPassword(e.target.value)}/></label>
            <button type="submit">{t('Sign in')}</button>
            {initialRequest&&<button type="button" onClick={()=>{setError('');setPassword('');setRegistering(true);}}>{t('Create your account')}</button>}
          </fieldset>
        </form> : !value && !initialRequest ? <form onSubmit={e => {e.preventDefault(); void send('issue');}}>
          <p>{t('Enter the recipient’s email address.')}</p>
          <fieldset disabled={busy}>
            <label>{t('Recipient email')}<input type="email" maxLength={254} required value={email} onChange={e => setEmail(e.target.value)}/></label>
            <button type="submit">{t('Create transfer invitation')}</button>
          </fieldset>
        </form> : !value ? <button disabled={busy} onClick={() => void send('status')}>{t('Check transfer status')}</button>
        : <>
          <h2>{value.shopName}</h2>
          <p role="status">{state && t(state)}</p>
          <p>{t('Recipient email')} <strong>{value.recipientEmail}</strong></p>
          <p>{t('Expires')} <time dateTime={value.expiresAt}>{new Date(value.expiresAt).toLocaleString()}</time></p>
          {state === 'Awaiting recipient consent' && value.viewer === 'ISSUER' && <>
            <p>{t(value.registrationPending?'Share the link so the recipient can verify their email and create an account.':'Share the invitation link with the recipient. They must sign in to accept.')}</p>
            <button type="button" onClick={() => void navigator.clipboard.writeText(new URL(href(value.requestId), location.origin).href)
              .then(() => setCopied(true)).catch(() => setError('Could not copy invitation link.'))}>
              {t(copied ? 'Link copied' : 'Copy invitation link')}
            </button>
          </>}
          {state === 'Awaiting recipient consent' && value.viewer === 'RECIPIENT' && <label className="platform-checkbox">
            <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/>{t('I agree to become the shop owner.')}
          </label>}
          {state === 'Awaiting recipient consent' && value.viewer === 'RECIPIENT' &&
            <button className="transfer-primary" disabled={busy || !confirmed} onClick={() => void send('accept')}>{t('Accept ownership invitation')}</button>}
          {state === 'Recipient accepted' && value.viewer === 'ISSUER' && <form onSubmit={e => {e.preventDefault(); void send('confirm');}}>
            <p>{t('Confirming transfers ownership and signs you out of your active sessions.')}</p>
            <label>{t('Current password')}<input type="password" required maxLength={72} autoComplete="current-password"
              value={password} disabled={busy} onChange={e => setPassword(e.target.value)}/></label>
            <button type="submit" disabled={busy}>{t('Confirm ownership transfer')}</button>
          </form>}
          {value.viewer === 'ISSUER' && (state === 'Awaiting recipient consent' || state === 'Recipient accepted') &&
            <button disabled={busy} onClick={() => void send('cancel')}>{t('Cancel transfer')}</button>}
          {state !== 'Transfer complete' &&
            <button disabled={busy} onClick={() => void send('status')}>{t('Check transfer status')}</button>}
        </>}
    </section>
  </main>;
}
