"use client";

import { useState } from "react";
import { useLanguage } from "@/lib/i18n/language-provider";
import { platformCaps, type PlatformSession } from "./platform-policy";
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
