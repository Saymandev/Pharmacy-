"use client";
import { Package } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-provider";
import { sellableStocks } from "./stock-selection";
import type { Medicine } from "./pos-types";

export function CatalogList({ medicines, branchId, selected, canAdd, cartQuantities, onAdd, onDetails, money }: {
  medicines: Medicine[]; branchId: string; selected: number; canAdd: boolean; cartQuantities: Record<string, number>;
  onAdd: (medicine: Medicine, keyboard: boolean) => void; onDetails?: (medicine: Medicine) => void; money: (amount: number) => string;
}) {
  const { t, language } = useLanguage();
  void money;
  const taka = (value: number) => `৳${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return <ul className="pos-catalog-list" aria-label={t("Medicine list")}>{medicines.map((medicine, index) => {
    const stocks = sellableStocks(medicine.stocks ?? [], branchId), first = stocks[0];
    const available = stocks.reduce((sum, row) => sum + row.quantity, 0);
    const name = language === "bn" ? medicine.nameBangla || medicine.name : medicine.name;
    const packSize = [medicine.strength, medicine.medicineUnit?.name || medicine.unit].filter(Boolean).join(" · ");
    const inCart = cartQuantities[medicine.id] ?? 0;
    return <li key={medicine.id}><button type="button" className="pos-catalog-list-row" data-pos-result={index}
      data-keyboard-active={selected === index ? "true" : undefined} aria-label={`${t("Add")} ${name}`}
      title={`${name}${medicine.genericName ? ` · ${medicine.genericName}` : ""}`} disabled={!canAdd || available <= 0} onClick={event => onAdd(medicine, event.detail === 0)}>
      <span className="pos-list-icon"><Package size={20} /></span>
      <span className="pos-list-main">
        <span className="pos-list-title"><strong>{name}</strong>{medicine.category?.name && <span className="pos-list-badge">{medicine.category.name}</span>}{packSize && <span className="pos-list-pack">{packSize}</span>}{inCart > 0 && <span className="pos-catalog-in-cart">✓ {t("In cart")} ×{inCart}</span>}</span>
        <small>{medicine.genericName || medicine.dosageForm || t("Pharmacy medicine")}</small>
      </span>
      <span className="pos-list-right">
        <span className={available > 0 ? "pos-list-stock is-in" : "pos-list-stock is-out"}>{available > 0 ? `${available} ${t("In stock")}` : t("Out of stock")}</span>
        <strong className="pos-list-price">{taka(Number(medicine.salePrice) || Number(first?.mrp) || Number(medicine.mrp) || 0)}</strong>
      </span>
    </button>{onDetails && <button type="button" className="pos-product-detail-trigger" aria-label={`${t("View details")} ${name}`} onClick={() => onDetails(medicine)}>{t("View details")}</button>}</li>;
  })}</ul>;
}
