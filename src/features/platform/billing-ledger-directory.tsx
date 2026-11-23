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

const invoiceStates = ["DRAFT", "VOID", "PAID", "PARTIALLY_PAID", "ISSUED", "OVERDUE"];
const paymentStates = ["REVERSED", "VERIFIED", "REJECTED", "PENDING"];
const recordId = /^[a-z0-9][a-z0-9_-]{0,127}$/i;

function validRow(value: unknown, invoices: boolean): value is LedgerRow {
  if (!value || typeof value !== "object") return false;
  const row = value as LedgerRow;
  return Object.keys(row).length === 9 &&
    typeof row.id === "string" && recordId.test(row.id) &&
    !!row.shop && Object.keys(row.shop).length === 3 &&
    typeof row.shop.id === "string" && recordId.test(row.shop.id) &&
    typeof row.shop.name === "string" && typeof row.shop.slug === "string" &&
    typeof row.createdAt === "string" && Number.isFinite(Date.parse(row.createdAt)) &&
    row.currency === "BDT" && Number.isSafeInteger(row.amountMinor) && Number.isSafeInteger(row.balanceMinor) &&
    (invoices
      ? (row.number === null || typeof row.number === "string") && invoiceStates.includes(row.state) && typeof row.settled === "boolean"
      : row.number === null && paymentStates.includes(row.state) && row.settled === null);
}

export function BillingLedgerDirectory({ kind, blocked, onOpenShop }: {
  kind: "invoices" | "payments";
  blocked: boolean;
  onOpenShop: (id: string) => void;
}) {
  const { t, language } = useLanguage();
  const invoices = kind === "invoices";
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
        if (!validPlatformPage(value, query.page, (row): row is LedgerRow => validRow(row, invoices))) {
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
  }, [invoices, key, kind, query.page, reload]);

  const title = t(invoices ? "All invoices" : "All payments");
  const balance = t(invoices ? "Amount due" : "Available credit");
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
            <thead><tr>{[t("Shop"), t("Status"), t("Amount"), balance, t("Created"), t("Review")].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{data.data.map(row => (
              <tr key={row.id}>
                <td data-label={t("Shop")}><strong>{row.shop.name}</strong><small>{row.number ?? row.shop.slug}</small></td>
                <td data-label={t("Status")}><span className="billing-directory-status" data-state={row.state}>{t(row.state)}</span>{row.settled && <small>{t("Settled")}</small>}</td>
                <td data-label={t("Amount")}>{row.currency} {money(row.amountMinor)}</td>
                <td data-label={balance}>{row.currency} {money(row.balanceMinor)}</td>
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
