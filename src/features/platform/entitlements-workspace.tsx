"use client";
import "./entitlements.css";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Select } from "@/components/ui/select";
import { DataSkeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/lib/i18n/language-provider";
import { sessionBoundary } from "@/lib/api/session-boundary";
import { createCommercialClient } from "./commercial-client";
import { PlatformError } from "./platform-client";
import { validPlatformPage } from "./platform-policy";
import {
  commercialFeatures,
  validPlanConfig,
  type PlanConfig,
} from "./commercial-policy";
type Version = {
  id: string;
  addonKey: string;
  version: number;
  revision: number;
  status: string;
  config: PlanConfig;
};
import { ActionMenu } from "@/components/ui/action-menu";
import { ShopAudiencePicker } from "./shop-audience-picker";

type Grant = {
  id: string;
  targetTenantId: string;
  revision: number;
  snapshot: PlanConfig;
  startsAt: string;
  endsAt: string | null;
  paidAt: string | null;
  canceledAt: string | null;
};
type Effective = {
  targetTenantId: string;
  state: string;
  operable: boolean;
  revision: string;
  features: PlanConfig["features"];
  limits: PlanConfig["limits"];
  usage: {
    branches: number;
    seats: number;
    storageBytes: number;
    reservedStorageBytes: number;
  };
};
export function validEffective(v: unknown, target: string): v is Effective {
  if (!v || typeof v !== "object") return false;
  const e = v as Effective;
  return (
    e.targetTenantId === target &&
    typeof e.state === "string" &&
    typeof e.operable === "boolean" &&
    typeof e.revision === "string" &&
    !!e.features &&
    commercialFeatures.every((k) => typeof e.features[k] === "boolean") &&
    !!e.limits &&
    !!e.usage &&
    (["branches", "seats", "storageBytes"] as const).every(
      (k) =>
        (e.limits[k] === null ||
          (Number.isSafeInteger(e.limits[k]) && Number(e.limits[k]) >= 0)) &&
        Number.isSafeInteger(e.usage[k]) &&
        e.usage[k] >= 0,
    ) &&
    Number.isSafeInteger(e.usage.reservedStorageBytes) &&
    e.usage.reservedStorageBytes >= 0
  );
}
export function EntitlementsWorkspace({
  target,
  canReadShops = false,
  canManage,
  blocked,
  onLock,
  onOpenBilling,
}: {
  target?: string;
  canReadShops?: boolean;
  canManage: boolean;
  blocked: boolean;
  onLock: (v: boolean) => void;
  onOpenBilling?: () => void;
}) {
  const { t } = useLanguage(),
    client = useRef<ReturnType<typeof createCommercialClient> | null>(null),
    live = useRef(false),
    guard = useRef(false),
    attempt = useRef<{
      path: string;
      method: string;
      body: unknown;
      key: string;
    } | null>(null);
  const initial: PlanConfig = {
    name: "",
    currency: "BDT",
    price: "0.00",
    audience: { kind: "PUBLIC", tenantIds: [] },
    term: { kind: "MONTHLY", days: null },
    trialDays: 0,
    graceDays: 0,
    features: Object.fromEntries(
      commercialFeatures.map((k) => [k, false]),
    ) as PlanConfig["features"],
    limits: { branches: 0, seats: 0, storageBytes: 0 },
  };
  const [checkedAt,setCheckedAt]=useState(0);
  const [versions, setVersions] = useState<Version[]>([]),
    [grants, setGrants] = useState<Grant[]>([]),
    [effective, setEffective] = useState<Effective | null>(null),
    [config, setConfig] = useState(initial),
    [addonKey, setAddonKey] = useState(""),
    [editing, setEditing] = useState<Version | null>(null),
    [selected, setSelected] = useState(""),
    [reason, setReason] = useState(""),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [uncertain, setUncertain] = useState(false),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [catalogStatus, setCatalogStatus] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [statusVersion, setStatusVersion] = useState<Version | null>(null);
  const editorDialog = useRef<HTMLDialogElement>(null);
  const statusDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = editorDialog.current;
    if (editorOpen) dialog?.showModal();
    return () => dialog?.close();
  }, [editorOpen]);
  useEffect(() => {
    const dialog = statusDialog.current;
    if (statusVersion) dialog?.showModal();
    return () => dialog?.close();
  }, [statusVersion]);
  const locked = busy || uncertain,
    ready =
      canManage && !blocked && !locked && confirm && reason.trim().length >= 5;
  useEffect(() => {
    const c = createCommercialClient(sessionBoundary.capture().signal);
    client.current = c;
    live.current = true;
    return () => {
      live.current = false;
      c.dispose();
    };
  }, [target]);
  useEffect(() => {
    const c = client.current;
    if (!c) return;
    let current = true;
    const query = new URLSearchParams({
      page: String(page),
      ...(target ? { targetTenantId: target, status: "PUBLISHED" } : catalogStatus ? { status: catalogStatus } : {}),
    });
    Promise.all([
      c.request<unknown>("addons?" + query),
      target ? c.request<{
        targetTenantId: string;
        effective: unknown;
        grants: Grant[];
      }>("shops/" + target + "/entitlements") : Promise.resolve(null),
    ])
      .then(([list, shop]) => {
        if (!current) return;
        if (
          !validPlatformPage(list, page, (value): value is Version => {
            if (!value || typeof value !== "object") return false;
            const version = value as Version;
            return typeof version.id === "string" &&
              typeof version.addonKey === "string" &&
              Number.isSafeInteger(version.version) && Number.isSafeInteger(version.revision) &&
              ["DRAFT", "PUBLISHED", "RETIRED"].includes(version.status) &&
              validPlanConfig(version.config);
          }) ||
          (target && (!shop || shop.targetTenantId !== target ||
            !validEffective(shop.effective, target) ||
            !Array.isArray(shop.grants) ||
            shop.grants.some(g => g.targetTenantId !== target || !validPlanConfig(g.snapshot))))

        )
          throw Error("Entitlement data could not be verified.");
        const last = Math.max(1, list.pagination.totalPages);
        if (page > last) {
          setPage(last);
          return;
        }
        setTotalPages(last);
        setVersions(list.data);
        if (target && shop && validEffective(shop.effective, target)) {
          setGrants(shop.grants);
          setCheckedAt(Date.now());
          setEffective(shop.effective);
        }
        setLoaded(true);
        setError("");
      })
      .catch((e) => {
        if (current) {
          setVersions([]);
          setSelected("");
          setGrants([]);
          setEffective(null);
          setLoaded(true);
          setError(e.message);
        }
      });
    return () => {
      current = false;
    };
  }, [target, revision, page, catalogStatus]);
  async function perform(path: string, method: string, body: unknown) {
    if (
      guard.current ||
      !client.current ||
      !canManage ||
      (!attempt.current && !ready)
    )
      return;
    guard.current = true;
    if (!attempt.current)
      attempt.current = { path, method, body, key: crypto.randomUUID() };
    setBusy(true);
    setError("");
    onLock(true);
    try {
      const a = attempt.current,
        v = await client.current.request<{ id: string }>(
          a.path,
          a.method,
          a.body,
          a.key,
        );
      if (!live.current) return;
      if (!v || typeof v.id !== "string")
        throw new PlatformError(
          "Add-on result could not be verified. Retry the same request.",
          502,
        );
      attempt.current = null;
      setUncertain(false);
      onLock(false);
      setEditing(null);
      setEditorOpen(false);
      setStatusVersion(null);
      setConfirm(false);
      setRevision((v) => v + 1);
    } catch (e) {
      if (!live.current) return;
      const unknown = !(e instanceof PlatformError) || e.status >= 500;
      setUncertain(unknown);
      onLock(unknown);
      if (!unknown) attempt.current = null;
      setError(e instanceof Error ? e.message : "Add-on operation failed.");
    } finally {
      guard.current = false;
      if (live.current) setBusy(false);
    }
  }
  function save(e: FormEvent) {
    e.preventDefault();
    if (!validPlanConfig(config) || config.trialDays || config.graceDays) {
      setError("Check the audience, term, features and limits.");
      return;
    }
    void perform(
      editing ? "addons/" + editing.id : "addons",
      editing ? "PATCH" : "POST",
      {
        ...(editing ? { revision: editing.revision } : { addonKey }),
        config,
        reason: reason.trim(),
      },
    );
  }
  const eligible = versions.filter(
    (v) =>
      v.status === "PUBLISHED" &&
      (v.config.audience.kind === "PUBLIC" ||
        !!target && v.config.audience.tenantIds.includes(target)),
  );
  function editVersion(version?: Version, clone = false) {
    setEditing(clone ? null : version ?? null);
    setConfig(version ? structuredClone(version.config) : initial);
    setAddonKey(version?.addonKey ?? "");
    setError("");
    setReason("");
    setConfirm(false);
    setEditorOpen(true);
  }

  function goToPage(next: number) {
    setLoaded(false);
    setSelected("");
    setVersions([]);
    setPage(next);
  }
  const pageControls = totalPages > 1 && <nav className="addon-pages" aria-label={t("Add-on pages")}>
    <button type="button" disabled={locked || blocked || !loaded || page === 1} onClick={() => goToPage(page - 1)}>{t("Previous")}</button>
    <span>{page} / {totalPages}</span>
    <button type="button" disabled={locked || blocked || !loaded || page === totalPages} onClick={() => goToPage(page + 1)}>{t("Next")}</button>
  </nav>;

  const retry = uncertain && (
    <button type="button" disabled={busy} onClick={() => {
      const pending = attempt.current;
      if (pending) void perform(pending.path, pending.method, pending.body);
    }}>{t("Retry same request")}</button>
  );
  const reasonFields = (
    <fieldset disabled={locked || blocked}>
      <label>{t("Add-on change reason")}
        <textarea minLength={5} maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} />
      </label>
      <label className="platform-checkbox">
        <input type="checkbox" checked={confirm} onChange={event => setConfirm(event.target.checked)} />
        <span>{t(target ? "I confirm this add-on agreement and selected shop." : "I confirm this add-on agreement.")}</span>
      </label>
    </fieldset>
  );

  return (
    <section
      className={target ? "platform-entitlements" : "platform-entitlements addon-catalog"}
      aria-label={t(target ? "Features and capacity" : "Add-on catalog")}
    >
      <header className="plan-catalog-header">
        <h3>{t(target ? "Features and capacity" : "Add-on catalog")}</h3>
        {!target && canManage && <button type="button" className="shops-primary-action" disabled={blocked || locked} onClick={() => editVersion()}>{t("Create add-on draft")}</button>}
      </header>
      {!target && <label className="addon-status-filter">{t("Status")}
        <select aria-label={t("Status")} value={catalogStatus} disabled={blocked || locked} onChange={event => {
          setCatalogStatus(event.target.value);
          goToPage(1);
        }}>
          <option value="">{t("All statuses")}</option>
          {["DRAFT", "PUBLISHED", "RETIRED"].map(status => <option value={status} key={status}>{t(status)}</option>)}
        </select>
      </label>}
      {error && !editorOpen && !statusVersion && <p role="alert">{t(error)} <button type="button" disabled={locked} onClick={() => setRevision(value => value + 1)}>{t("Retry access")}</button></p>}
      {!loaded && <DataSkeleton rows={3} />}
      {effective && (
        <>
          <p>{t(effective.state)}</p>
          <dl className="entitlement-usage">
            {(["branches", "seats", "storageBytes"] as const).map((k) => (
              <div key={k}>
                <dt>
                  {t(
                    {
                      branches: "Branches",
                      seats: "Team seats",
                      storageBytes: "Storage bytes",
                    }[k],
                  )}
                </dt>
                <dd>
                  {effective.usage[k]} /{" "}
                  {effective.limits[k] === null
                    ? t("Unlimited")
                    : effective.limits[k]}
                </dd>
              </div>
            ))}
            <div>
              <dt>{t("Reserved storage bytes")}</dt>
              <dd>{effective.usage.reservedStorageBytes}</dd>
            </div>
          </dl>
          <p>
            {t("Enabled modules")}:{" "}
            {commercialFeatures
              .filter((k) => effective.features[k])
              .map((k) => t(k))
              .join(", ") || t("None")}
          </p>
        </>
      )}
      {target && canManage && reasonFields}
      {canManage && !target && editorOpen && (
        <dialog ref={editorDialog} className="platform-confirm commercial-editor-dialog" aria-label={t(editing ? "Edit draft" : "Create add-on draft")} onCancel={event => {
          event.preventDefault();
          if (!locked) setEditorOpen(false);
        }}>
          <h3>{t(editing ? "Edit draft" : "Create add-on draft")}</h3>
          {error && <p role="alert">{t(error)}</p>}
            <form onSubmit={save}>
              <fieldset className="addon-editor-fields" disabled={locked || blocked}>
                <label>
                  {t("Add-on key")}
                  <input
                    required
                    disabled={!!editing}
                    value={addonKey}
                    pattern="[a-z0-9]+(\x2d[a-z0-9]+)*"
                    maxLength={80}
                    onChange={(e) => setAddonKey(e.target.value)}
                  />
                </label>
                <label>
                  {t("Add-on name")}
                  <input
                    required
                    value={config.name}
                    maxLength={150}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, name: e.target.value }))
                    }
                  />
                </label>
                <label>
                  {t("Price (BDT)")}
                  <input
                    required
                    inputMode="decimal"
                    value={config.price}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, price: e.target.value }))
                    }
                  />
                </label>
                <label>
                  {t("Audience")}
                  <Select
                    aria-label={t("Audience")}
                    value={config.audience.kind}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        audience:
                          e.target.value === "PUBLIC"
                            ? { kind: "PUBLIC", tenantIds: [] }
                            : { kind: "DEDICATED", tenantIds: [] },
                      }))
                    }
                  >
                    <option value="DEDICATED">
                      {t("DEDICATED")}
                    </option>
                    <option value="PUBLIC">{t("Public")}</option>
                  </Select>
                </label>
                {config.audience.kind === "DEDICATED" && (
                  <ShopAudiencePicker allowed={canReadShops} value={config.audience.tenantIds} onChange={ids => {
                    setConfig(previous => ({ ...previous, audience: { kind: "DEDICATED", tenantIds: ids } }));
                  }} />
                )}
                <label>
                  {t("Term")}
                  <Select
                    value={config.term.kind}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        term: {
                          kind: e.target.value as PlanConfig["term"]["kind"],
                          days: e.target.value === "FIXED_DAYS" ? 30 : null,
                        },
                      }))
                    }
                  >
                    {["MONTHLY", "ANNUAL", "FIXED_DAYS", "LIFETIME"].map(
                      (k) => (
                        <option key={k} value={k}>
                          {t(k)}
                        </option>
                      ),
                    )}
                  </Select>
                </label>
                {config.term.kind === "FIXED_DAYS" && (
                  <label>
                    {t("Term days")}
                    <input
                      type="number"
                      required
                      min={1}
                      max={3660}
                      value={config.term.days ?? 30}
                      onChange={(e) =>
                        setConfig((c) => ({
                          ...c,
                          term: { ...c.term, days: Number(e.target.value) },
                        }))
                      }
                    />
                  </label>
                )}
                <div className="addon-feature-list">
                  {commercialFeatures.map((k) => (
                    <label className="platform-checkbox" key={k}>
                      <input
                        type="checkbox"
                        checked={config.features[k]}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            features: { ...c.features, [k]: e.target.checked },
                          }))
                        }
                      />
                      <span>{t(k)}</span>
                    </label>
                  ))}
                </div>
                {(["branches", "seats", "storageBytes"] as const).map((k) => (
                  <div key={k}>
                    <label>
                      {t(
                        {
                          branches: "Extra branches",
                          seats: "Extra team seats",
                          storageBytes: "Extra storage bytes",
                        }[k],
                      )}
                      <input
                        type="number"
                        min={0}
                        max={Number.MAX_SAFE_INTEGER}
                        disabled={config.limits[k] === null}
                        value={config.limits[k] ?? 0}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            limits: {
                              ...c.limits,
                              [k]: Number(e.target.value),
                            },
                          }))
                        }
                      />
                    </label>
                    <label className="platform-checkbox">
                      <input
                        type="checkbox"
                        checked={config.limits[k] === null}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            limits: {
                              ...c.limits,
                              [k]: e.target.checked ? null : 0,
                            },
                          }))
                        }
                      />
                      <span>{t("Explicit unlimited capacity")}</span>
                    </label>
                  </div>
                ))}
              </fieldset>
              {reasonFields}
              <footer>
                <button type="button" disabled={locked} onClick={() => setEditorOpen(false)}>{t("Close")}</button>
                {uncertain ? retry : <button type="submit" disabled={!ready}>{t("Save add-on draft")}</button>}
              </footer>
            </form>
        </dialog>
      )}
      {!target && loaded && !error && !versions.length && <p>{t("No add-on versions yet.")}</p>}
      {!target && <ul className="billing-records">
        {versions.map(version => (
          <li key={version.id}>
            <strong>{version.config.name} · v{version.version}</strong>
            <p>{t(version.status)} · BDT {version.config.price} · {t(version.config.audience.kind)}</p>
            <details><summary>{t("Preview agreed terms")}</summary>
              <p>{t("Term")}: {t(version.config.term.kind)}{version.config.term.days !== null && ` · ${version.config.term.days} ${t("Term days")}`}</p>
              <p>{t("Enabled modules")}: {commercialFeatures.filter(key => version.config.features[key]).map(key => t(key)).join(", ") || t("None")}</p>
              <p>{t("Extra branches")}: {version.config.limits.branches ?? t("Unlimited")} · {t("Extra team seats")}: {version.config.limits.seats ?? t("Unlimited")} · {t("Extra storage bytes")}: {version.config.limits.storageBytes ?? t("Unlimited")}</p>
              {version.config.audience.kind === "DEDICATED" && <p>{t("Eligible shops")}: {version.config.audience.tenantIds.length}</p>}
            </details>
            {canManage && <ActionMenu label={`${t("Actions")}: ${version.config.name} · v${version.version}`} disabled={blocked || locked} items={[
              { label: t("Clone as new version"), onSelect: () => editVersion(version, true) },
              ...(version.status === "DRAFT" ? [{ label: t("Edit draft"), onSelect: () => editVersion(version) }] : []),
              ...(version.status === "RETIRED" ? [] : [{
                label: t(version.status === "DRAFT" ? "Publish version" : "Retire version"),
                onSelect: () => {
                  setError("");
                  setReason("");
                  setConfirm(false);
                  setStatusVersion(version);
                },
              }]),
            ]} />}
          </li>
        ))}
      </ul>}
      {!target && pageControls}
      {statusVersion && <dialog ref={statusDialog} className="platform-confirm" aria-label={t(statusVersion.status === "DRAFT" ? "Publish version" : "Retire version")} onCancel={event => {
        event.preventDefault();
        if (!locked) setStatusVersion(null);
      }}>
        <h3>{t(statusVersion.status === "DRAFT" ? "Publish version" : "Retire version")}</h3>
        <p>{statusVersion.config.name} · v{statusVersion.version} · BDT {statusVersion.config.price}</p>
        {error && <p role="alert">{t(error)}</p>}
        {reasonFields}
        <footer>
          <button type="button" disabled={locked} onClick={() => setStatusVersion(null)}>{t("Cancel")}</button>
          {uncertain ? retry : <button type="button" disabled={!ready} onClick={() => void perform("addons/" + statusVersion.id + "/status", "POST", {
            revision: statusVersion.revision,
            status: statusVersion.status === "DRAFT" ? "PUBLISHED" : "RETIRED",
            reason: reason.trim(),
          })}>{t("Confirm")}</button>}
        </footer>
      </dialog>}
      {target && canManage && (
        <fieldset disabled={locked || blocked}>
          <label>
            {t("Eligible add-on")}
            <Select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">{t("Choose add-on")}</option>
              {eligible.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.config.name} · BDT {v.config.price}
                </option>
              ))}
            </Select>
          </label>
          {pageControls}
          <button
            disabled={!ready || !selected}
            onClick={() =>
              void perform("shops/" + target + "/addons", "POST", {
                addonVersionId: selected,
                startsAt: new Date().toISOString(),
                reason: reason.trim(),
              })
            }
          >
            {t("Assign add-on")}
          </button>
          <p>
            {t(
              "Paid add-ons require a verified billing invoice before access increases.",
            )}
          </p>
          {loaded && !eligible.length && <p>{t("No eligible published add-ons. Publish an add-on version in the catalog first.")}</p>}
        </fieldset>
      )}
      <ul className="billing-records">
        {grants.map((g) => (
          <li key={g.id}>
            <strong>{g.snapshot.name}</strong>
            <p>{t("Price (BDT)")}: {g.snapshot.price} · {t("Term")}: {t(g.snapshot.term.kind)}</p>
            <p>
              {t(
                g.canceledAt
                  ? "Canceled"
                  : !g.paidAt && Number(g.snapshot.price) > 0
                    ? "Payment required"
                    : g.endsAt && Date.parse(g.endsAt) <= checkedAt
                      ? "Expired"
                      : Date.parse(g.startsAt) > checkedAt
                        ? "Scheduled"
                        : "Active",
              )}
            </p>
            {!g.canceledAt && !g.paidAt && Number(g.snapshot.price) > 0 && onOpenBilling && (
              <button type="button" disabled={blocked || locked} onClick={onOpenBilling}>
                {t("Review add-on billing")}
              </button>
            )}
            {canManage && !g.canceledAt && (
              <button
                disabled={!ready}
                onClick={() =>
                  void perform(
                    "shops/" + target + "/addons/" + g.id + "/cancel",
                    "POST",
                    { revision: g.revision, reason: reason.trim() },
                  )
                }
              >
                {t("Cancel add-on")}
              </button>
            )}
          </li>
        ))}
      </ul>
      {target && retry}
    </section>
  );
}
