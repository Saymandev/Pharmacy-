"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLanguage } from "@/lib/i18n/language-provider";
import { platformCaps, type PlatformSession } from "./platform-policy";
import { sessionBoundary } from "@/lib/api/session-boundary";
import { createCommercialClient } from "./commercial-client";
import { PlatformError } from "./platform-client";
import {PlatformRoles,type RoleTarget} from "./platform-roles";
import {GlobalSuperAdminDialog,type AdminTarget} from "./global-super-admin-dialog";
import {OperatorInvitations} from "./operator-invitations";
import "./platform-access.css";

const themes = ["platform:customization:read", "platform:customization:manage"] as const;

const notifications = ["platform:operations:read", "platform:operations:manage"] as const;

export function PlatformAccess({ session, writesEnabled, onRefresh }: {
  session: PlatformSession;
  writesEnabled: boolean;
  onRefresh: () => void;
}) {
  const { t } = useLanguage();
  const [showAll, setShowAll] = useState(false);
  const [roleTarget,setRoleTarget]=useState<RoleTarget|null>(null);
  const [roleRevision,setRoleRevision]=useState(0);
  const granted = new Set(session.capabilities);
  const visible = showAll ? platformCaps : session.capabilities;

  return (
    <section className="platform-access" aria-label={t("Platform access")}>
      <header>
        <h2>{t("Platform access")}</h2>
        <button type="button" onClick={onRefresh}>{t("Recheck access")}</button>
      </header>
      <section className="platform-access-card">
        <h3>{t("Themes & templates")}</h3>
        <p>{t("Viewing the catalog requires read access. Creating or publishing versions also requires manage access and enabled platform writes.")}</p>
        <ul>{themes.map(capability => (
          <li key={capability}>
            <code>{capability}</code>
            <span>{t(granted.has(capability) ? "Granted" : "Access required")}</span>
          </li>
        ))}</ul>
        <p>{t(writesEnabled ? "Platform writes enabled" : "Platform writes disabled")}</p>
      </section>
      <section className="platform-access-card">
        <h3>{t("Notifications & operations")}</h3>
        <p>{t("Read access opens the notification queue. Scanning and retrying also require manage access and enabled platform writes.")}</p>
        <ul>{notifications.map(capability => (
          <li key={capability}>
            <code>{capability}</code>
            <span>{t(granted.has(capability) ? "Granted" : "Access required")}</span>
          </li>
        ))}</ul>
      </section>
      {granted.has("platform:operators:read") && granted.has("platform:operators:manage") && <>
        <PlatformRoles capabilities={session.capabilities} writesEnabled={writesEnabled} target={roleTarget}
          onCloseTarget={()=>setRoleTarget(null)} onChange={()=>setRoleRevision(value=>value+1)}/>
        <OperatorInvitations key={`invites:${session.operatorId}:${roleRevision}`} capabilities={session.capabilities} writesEnabled={writesEnabled}/>
      </>}
      {granted.has("platform:operators:read") && (
        <OperatorDirectory key={`${session.operatorId}:${roleRevision}`} session={session} onAssignRole={setRoleTarget} canManage={writesEnabled && granted.has("platform:operators:manage")} />
      )}
      <section className="platform-access-card">
        <h3>{t("Your operator permissions")}</h3>
        <label><input type="checkbox" checked={showAll} onChange={event => setShowAll(event.target.checked)} /> {t("Include permissions you do not have")}</label>
        {visible.length ? <ul>{visible.map(capability => (
          <li key={capability}>
            <code>{capability}</code>
            <span>{t(granted.has(capability) ? "Granted" : "Access required")}</span>
          </li>
        ))}</ul> : <p>{t("No operator permissions assigned.")}</p>}
      </section>
    </section>
  );
}

type OperatorPage = {
  items: { id: string; status: "ACTIVE" | "DISABLED"; identityActive: boolean; capabilities: string[]; updatedAt?: string; platformRoleId?: string; isGlobalAdmin?: boolean }[];
  hasNext: boolean;
};

function validOperatorPage(value: unknown): value is OperatorPage {
  if (!value || typeof value !== "object") return false;
  const { items, hasNext } = value as OperatorPage;
  return typeof hasNext === "boolean" && Array.isArray(items) && items.length <= 20 &&
    items.every(item => item && typeof item.id === "string" &&
      (item.status === "ACTIVE" || item.status === "DISABLED") &&
      typeof item.identityActive === "boolean" &&
      Array.isArray(item.capabilities) && item.capabilities.every((capability: unknown) => typeof capability === "string"));
}

function OperatorDirectory({ session, canManage,onAssignRole }: { session: PlatformSession; canManage: boolean;onAssignRole:(target:RoleTarget)=>void }) {
  const operatorId = session.operatorId;
  const { t } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const saveGuard = useRef(false);
  const [selected, setSelected] = useState<OperatorPage["items"][number]>();
  const [mode, setMode] = useState<"status" | "capabilities" | "create">("status");
  const [capabilities, setCapabilities] = useState<string[]>([]);
  const [username, setUsername] = useState("");
  const [notice, setNotice] = useState("");
  const [reason, setReason] = useState("");
  const [saveKey, setSaveKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [page, setPage] = useState(1);
  const [adminTarget,setAdminTarget]=useState<AdminTarget|null>(null);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    page: number; attempt: number; data?: OperatorPage; denied?: boolean;
  }>();
  const current = result?.page === page && result.attempt === attempt ? result : undefined;
  const data = current?.data;

  useEffect(() => {
    const client = createCommercialClient(sessionBoundary.capture().signal);
    let active = true;
    void client.request<unknown>(`operators?page=${page}`).then(data => {
      if (!validOperatorPage(data)) throw new Error("Invalid operator directory response");
      if (active) setResult({ page, attempt, data });
    }).catch(error => {
      if (active) setResult({ page, attempt, denied: error instanceof PlatformError && error.status === 403 });
    });
    return () => {
      active = false;
      client.dispose();
    };
  }, [page, attempt]);

  function openEditor(operator: OperatorPage["items"][number] | undefined, editor: typeof mode) {
    setSelected(operator);
    setMode(editor);
    setCapabilities(operator?.capabilities ?? []);
    setUsername("");
    setNotice("");
    setReason("");
    setMessage("");
    setSaveKey(crypto.randomUUID());
    dialog.current?.showModal();
  }

  const creating = mode === "create";
  const incomplete = creating ? !username.trim() || !capabilities.length : !selected?.updatedAt;

  async function saveOperator(event: FormEvent) {
    event.preventDefault();
    if (!canManage || incomplete || reason.trim().length < 5 || saveGuard.current) return;
    saveGuard.current = true;
    setBusy(true);
    setMessage("");
    const client = createCommercialClient(sessionBoundary.capture().signal);
    const status = selected?.status === "ACTIVE" ? "DISABLED" : "ACTIVE";
    try {
      if (creating) {
        await client.request("operators", "POST", { username: username.trim(), capabilities, reason: reason.trim() }, saveKey);
        setNotice("Operator added.");
      } else if (selected) {
        await client.request(`operators/${encodeURIComponent(selected.id)}/${mode}`, "PATCH", {
          ...(mode === "status" ? { status } : { capabilities }),
          reason: reason.trim(),
          expectedUpdatedAt: selected.updatedAt,
        }, saveKey);
      }
      dialog.current?.close();
      setAttempt(value => value + 1);
    } catch (error) {
      if (error instanceof PlatformError && error.status === 409) {
        if (creating) {
          setMessage("Check that the username belongs to an active, verified account without existing platform access.");
        } else {
          dialog.current?.close();
          setMessage("Operator record changed or action is unavailable.");
          setAttempt(value => value + 1);
        }
      } else {
        setMessage("Could not confirm the operator change. Retry with the same reason.");
      }
    } finally {
      client.dispose();
      saveGuard.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="platform-access-card" aria-label={t("Platform operators")}>
      <header className="platform-operator-heading">
        <h3>{t("Platform operators")}</h3>
        {canManage && <button type="button" className="shops-primary-action"
          onClick={() => openEditor(undefined, "create")}>{t("Add operator")}</button>}
      </header>
      {adminTarget&&<GlobalSuperAdminDialog target={adminTarget} onClose={()=>setAdminTarget(null)} onSaved={()=>{
        setAdminTarget(null);setAttempt(value=>value+1);setNotice('Administrator access updated.');
      }}/>}
      {notice && <p role="status">{t(notice)}</p>}
      {message && <p role="alert">{t(message)}</p>}
      <dialog ref={dialog} aria-labelledby="operator-status-title" onCancel={event => { if (busy) event.preventDefault(); }}>
        <form onSubmit={event => void saveOperator(event)}>
          <h3 id="operator-status-title">{t(creating ? "Add operator" : mode === "capabilities" ? "Edit operator permissions" : selected?.status === "ACTIVE" ? "Disable operator" : "Enable operator")}</h3>
          {creating ? (
            <label>{t("Verified account username")}
              <input required maxLength={128} disabled={busy} value={username}
                onChange={event => { setUsername(event.target.value); setSaveKey(crypto.randomUUID()); }} />
            </label>
          ) : <p><code>{selected?.id}</code></p>}
          {mode !== "status" && (
            <fieldset className="platform-operator-capabilities" disabled={busy}>
              <legend>{t("Permissions")}</legend>
              {session.capabilities.filter(capability => capability !== "platform:operators:manage").map(capability => (
                <label key={capability}>
                  <input type="checkbox" checked={capabilities.includes(capability)} onChange={event => {
                    setCapabilities(event.target.checked
                      ? [...capabilities, capability]
                      : capabilities.filter(value => value !== capability));
                    setSaveKey(crypto.randomUUID());
                  }} />
                  <code>{capability}</code>
                </label>
              ))}
            </fieldset>
          )}
          <label>{t("Reason")}
            <textarea required minLength={5} maxLength={1000} disabled={busy}
              value={reason} onChange={event => { setReason(event.target.value); setSaveKey(crypto.randomUUID()); }} />
          </label>
          {message && <p role="alert">{t(message)}</p>}
          <div className="platform-operator-pagination">
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>{t("Cancel")}</button>
            <button type="submit" disabled={busy || !canManage || incomplete || reason.trim().length < 5}>{t(creating ? "Add operator" : "Confirm")}</button>
          </div>
        </form>
      </dialog>
      {!current && <p role="status">{t("Loading platform operators…")}</p>}
      {current?.denied && <p role="alert">{t("Access required")}</p>}
      {current && !data && !current.denied && (
        <div role="alert">
          <p>{t("Could not load platform operators.")}</p>
          <button type="button" onClick={() => setAttempt(value => value + 1)}>{t("Retry")}</button>
        </div>
      )}
      {data && !data.items.length && <p>{t("No operators on this page.")}</p>}
      {data && data.items.length > 0 && (
        <ul>{data.items.map(operator => (
          <li key={operator.id}>
            <div>
              <code>{operator.id}</code>
              {operator.isGlobalAdmin&&<p>{t("Global Super Admin")}</p>}
              {operator.id === operatorId && <p>{t("Your account")}</p>}
              <p>{t(operator.identityActive && operator.status === "ACTIVE" ? "Active" : "Disabled")}</p>
            </div>
            <details>
              <summary>{t("Permissions")} ({operator.capabilities.length})</summary>
              <ul>{operator.capabilities.map(capability => <li key={capability}><code>{capability}</code></li>)}</ul>
            </details>
            {canManage&&session.isGlobalAdmin&&operator.id!==operatorId&&operator.updatedAt&&
              operator.identityActive&&operator.status==="ACTIVE"&&!operator.platformRoleId&&
              <button type="button" onClick={()=>operator.updatedAt&&setAdminTarget({
                id:operator.id,updatedAt:operator.updatedAt,isGlobalAdmin:operator.isGlobalAdmin,
              })}>{t(operator.isGlobalAdmin?"Remove Global Super Admin access":"Appoint Global Super Admin")}</button>}
            {canManage && operator.id !== operatorId && operator.updatedAt &&
              (operator.status === "ACTIVE" || operator.identityActive) &&
              !operator.capabilities.includes("platform:operators:manage") &&
              operator.capabilities.every(capability => session.capabilities.includes(capability)) && (
              <div className="platform-operator-actions">
                {!operator.platformRoleId&&<button type="button" onClick={() => openEditor(operator, "capabilities")}>{t("Edit operator permissions")}</button>}
                <button type="button" onClick={()=>onAssignRole(operator)}>{t(operator.platformRoleId?'Change platform role':'Assign platform role')}</button>
                <button type="button" onClick={() => openEditor(operator, "status")}>
                  {t(operator.status === "ACTIVE" ? "Disable operator" : "Enable operator")}
                </button>
              </div>
            )}
          </li>
        ))}</ul>
      )}
      {(page > 1 || data?.hasNext) && (
        <footer className="platform-operator-pagination">
          <button type="button" disabled={page === 1 || !current} onClick={() => setPage(page - 1)}>{t("Previous")}</button>
          <button type="button" disabled={!data?.hasNext} onClick={() => setPage(page + 1)}>{t("Next")}</button>
        </footer>
      )}
    </section>
  );
}
