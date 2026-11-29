"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { api } from "@/lib/api/client";
import { DataSkeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/lib/i18n/language-provider";
import { validPlatformPage, type PlatformPage } from "./platform-policy";

type LedgerRow = {
  id: string;
  shop: { id: string; name: string; slug: string };
  createdAt: string;
  currency: "BDT";
  number: string | null;
  state: string;
  amountMinor: number;
  balanceMinor: number;
  settled: boolean | null;
};

export const billingLedgerDirectories = {
  invoices: { title: "All invoices", balance: "Amount due", states: ["DRAFT", "VOID", "PAID", "PARTIALLY_PAID", "ISSUED", "OVERDUE"] },
  payments: { title: "All payments", balance: "Available credit", states: ["REVERSED", "VERIFIED", "REJECTED", "PENDING"] },
  credits: { title: "All credits", balance: "Available credit", states: ["SHOP_CREDIT", "CREDIT_NOTE"] },
  refunds: { title: "All refunds", balance: "Reserved refund", states: ["PENDING", "APPROVED", "REJECTED"] },
  reconciliation: { title: "Reconciliation", balance: null, states: ["AWAITING_SETTLEMENT", "AWAITING_VERIFICATION", "AWAITING_REFUND_REVIEW", "GATEWAY_FAILED", "GATEWAY_PENDING"] },
  allocations: { title: "All allocations", balance: "Amount still allocated", states: ["ALLOCATED", "PARTIALLY_RELEASED", "RELEASED"] },
};
export type BillingLedgerKind = keyof typeof billingLedgerDirectories;
const statusLabels: Record<string, string> = {
  AWAITING_SETTLEMENT: "Awaiting settlement",
  AWAITING_VERIFICATION: "Awaiting verification",
  AWAITING_REFUND_REVIEW: "Awaiting refund review",
  GATEWAY_FAILED: "Gateway failed",
  GATEWAY_PENDING: "Gateway pending",
  PARTIALLY_PAID: "Partially paid",
  PARTIALLY_RELEASED: "Partially released",
  SHOP_CREDIT: "Shop credit",
  CREDIT_NOTE: "Credit note",
};
const recordId = /^[a-z0-9][a-z0-9_-]{0,127}$/i;

function validRow(value: unknown, kind: BillingLedgerKind): value is LedgerRow {
  if (!value || typeof value !== "object") return false;
  const row = value as LedgerRow;
  return Object.keys(row).length === 9 &&
    typeof row.id === "string" && recordId.test(row.id) &&
    !!row.shop && Object.keys(row.shop).length === 3 &&
    typeof row.shop.id === "string" && recordId.test(row.shop.id) &&
    typeof row.shop.name === "string" && typeof row.shop.slug === "string" &&
    typeof row.createdAt === "string" && Number.isFinite(Date.parse(row.createdAt)) &&
    row.currency === "BDT" && Number.isSafeInteger(row.amountMinor) && Number.isSafeInteger(row.balanceMinor) &&
    billingLedgerDirectories[kind].states.includes(row.state) &&
    (kind === "invoices"
      ? (row.number === null || typeof row.number === "string") && typeof row.settled === "boolean"
      : (row.number === null || kind === "reconciliation" && typeof row.number === "string") && row.settled === null);
}

export function BillingLedgerDirectory({ kind, blocked, onOpenShop }: {
  kind: BillingLedgerKind;
  blocked: boolean;
  onOpenShop: (id: string) => void;
}) {
  const { t, language } = useLanguage();
  const directory = billingLedgerDirectories[kind];
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState({ page: 1, search: "" });
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{ key: string; page?: PlatformPage<LedgerRow>; error?: string }>();
  const key = new URLSearchParams({ page: String(query.page), search: query.search }).toString();
  const current = result?.key === key ? result : undefined;
  const data = current?.page;
  const locale = language === "bn" ? "bn-BD" : "en-BD";
  const money = (amount: number) => (amount / 100).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  useEffect(() => {
    const controller = new AbortController();
    void api.get<unknown>(`/platform/billing-ledger/${kind}?${key}`, { signal: controller.signal })
      .then(value => {
        if (controller.signal.aborted) return;
        if (!validPlatformPage(value, query.page, (row): row is LedgerRow => validRow(row, kind))) {
          throw new Error("Billing ledger could not be verified.");
        }
        const last = Math.max(1, value.pagination.totalPages);
        if (query.page > last) setQuery(previous => ({ ...previous, page: last }));
        else setResult({ key, page: value });
      })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ key, error: error instanceof Error ? error.message : "Billing ledger could not be loaded." });
      });
    return () => controller.abort();
  }, [key, kind, query.page, reload]);

  const title = t(directory.title);
  const balance = directory.balance ? t(directory.balance) : null;
  const refresh = () => {
    setResult(undefined);
    setReload(previous => previous + 1);
  };
  return (
    <section className="billing-request-directory" aria-label={title}>
      <header><h2>{title}</h2><button type="button" disabled={blocked || !current} onClick={refresh}>{t("Refresh directory")}</button></header>
      <form className="billing-directory-toolbar" onSubmit={event => {
        event.preventDefault();
        if (!blocked) setQuery({ page: 1, search: search.trim() });
      }}>
        <label><input type="search" aria-label={t("Search by shop name or slug")} placeholder={t("Search by shop name or slug")} value={search} maxLength={200} onChange={event => setSearch(event.target.value)} disabled={blocked} /></label>
        <button type="submit" disabled={blocked}>{t("Search")}</button>
      </form>
      {!current && <DataSkeleton rows={4}>{t("Loading…")}</DataSkeleton>}
      {current?.error && <div className="billing-directory-empty" role="alert"><p>{t(current.error)}</p><button type="button" disabled={blocked} onClick={refresh}>{t("Retry access")}</button></div>}
      {data && (data.data.length ? (
        <>
          <div className="billing-directory-table"><table>
            <thead><tr>{[t("Shop"), t("Status"), t("Amount"), ...(balance ? [balance] : []), t("Created"), t("Review")].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{data.data.map(row => (
              <tr key={row.id + row.state}>
                <td data-label={t("Shop")}><strong>{row.shop.name}</strong><small>{row.number ?? row.shop.slug}</small></td>
                <td data-label={t("Status")}><span className="billing-directory-status" data-state={row.state}>{language === "en" ? statusLabels[row.state] ?? row.state : t(row.state)}</span>{row.settled && <small>{t("Settled")}</small>}</td>
                <td data-label={t("Amount")}>{row.currency} {money(row.amountMinor)}</td>
                {balance && <td data-label={balance}>{kind === "invoices" && row.state === "VOID" ? t("Voided — no payment due") : `${row.currency} ${money(row.balanceMinor)}`}</td>}
                <td data-label={t("Created")}><time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleDateString(locale, { timeZone: "Asia/Dhaka" })}</time></td>
                <td><button type="button" disabled={blocked} aria-label={`${t("Open billing for")} ${row.shop.name}`} onClick={() => onOpenShop(row.shop.id)}>{t("Review shop")}<ArrowUpRight size={15} /></button></td>
              </tr>
            ))}</tbody>
          </table></div>
          {data.pagination.totalPages > 1 && <nav aria-label={title}>
            <button type="button" disabled={blocked || !data.pagination.hasPreviousPage} onClick={() => setQuery(value => ({ ...value, page: value.page - 1 }))}>{t("Previous")}</button>
            <span>{query.page.toLocaleString(locale)} / {data.pagination.totalPages.toLocaleString(locale)}</span>
            <button type="button" disabled={blocked || !data.pagination.hasNextPage} onClick={() => setQuery(value => ({ ...value, page: value.page + 1 }))}>{t("Next")}</button>
          </nav>}
        </>
      ) : <div className="billing-directory-empty"><p>{t("No matching billing records")}</p></div>)}
    </section>
  );
}
