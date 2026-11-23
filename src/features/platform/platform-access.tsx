"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n/language-provider";
import { platformCaps, type PlatformSession } from "./platform-policy";
import { sessionBoundary } from "@/lib/api/session-boundary";
import { createCommercialClient } from "./commercial-client";
import { PlatformError } from "./platform-client";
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
      {granted.has("platform:operators:read") && (
        <OperatorDirectory key={session.operatorId} operatorId={session.operatorId} />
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
  items: { id: string; status: "ACTIVE" | "DISABLED"; identityActive: boolean; capabilities: string[] }[];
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

function OperatorDirectory({ operatorId }: { operatorId: string }) {
  const { t } = useLanguage();
  const [page, setPage] = useState(1);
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

  return (
    <section className="platform-access-card" aria-label={t("Platform operators")}>
      <h3>{t("Platform operators")}</h3>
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
              {operator.id === operatorId && <p>{t("Your account")}</p>}
              <p>{t(operator.identityActive && operator.status === "ACTIVE" ? "Active" : "Disabled")}</p>
            </div>
            <details>
              <summary>{t("Permissions")} ({operator.capabilities.length})</summary>
              <ul>{operator.capabilities.map(capability => <li key={capability}><code>{capability}</code></li>)}</ul>
            </details>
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
