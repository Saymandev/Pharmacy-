"use client";

/**
 * Shared filter popup modal (application-wide pattern).
 *
 * One consistent modal for every list screen's filters: a Filter button opens
 * a centred <dialog> with that screen's filter fields, Apply applies them,
 * Clear resets them, and the Filter button shows an active-filter count.
 * Backdrop click and Escape close the modal (draft changes are discarded);
 * focus returns to the element that opened it. All colours come from theme
 * CSS variables only (see .filter-modal-* rules in src/app/controls.css).
 *
 * API:
 *   <FilterButton count={n} onClick={open} expanded={open} shortcutLabel="F6" buttonRef={triggerRef} />
 *   <FilterModal open={open} onClose={close} onApply={apply} onClear={clear}
 *                title={t('Filters')} activeCount={n}>
 *     ...that screen's filter fields (Selects, inputs, checkboxes)...
 *   </FilterModal>
 *
 * Draft state stays with the calling screen: keep the draft values in the
 * screen, pass them as children, and only copy them into the applied filter
 * state inside onApply. onClear must reset the applied filters (and close).
 */

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Filter, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-provider";
import { Button } from "./button";

export function FilterButton({ count, onClick, expanded, className, shortcutLabel, ariaControls, buttonRef }: {
  count?: number;
  onClick: () => void;
  expanded?: boolean;
  className?: string;
  /** Visible keyboard-hint badge, e.g. "F6". */
  shortcutLabel?: string;
  ariaControls?: string;
  /** Forwarded so the caller can return focus to the trigger after close. */
  buttonRef?: RefObject<HTMLButtonElement | null>;
}) {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      ref={buttonRef}
      className={className ?? "filter-modal-trigger"}
      aria-expanded={expanded}
      aria-controls={ariaControls}
      onClick={onClick}
    >
      <Filter size={16} />
      {t("Filters")}
      {!!count && <span className="filter-count-badge" aria-label={`${count} ${t("Filters")}`}>{count}</span>}
      {shortcutLabel && <kbd>{shortcutLabel}</kbd>}
    </button>
  );
}

export function FilterModal({ open, onClose, onApply, onClear, title, activeCount, children }: {
  open: boolean;
  onClose: () => void;
  onApply: () => void;
  /** Reset the applied filters (screens close the modal inside this handler). */
  onClear: () => void;
  title?: string;
  activeCount?: number;
  children: ReactNode;
}) {
  const { t } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    node.showModal();
    node.querySelector<HTMLElement>("select:not(:disabled),input:not(:disabled),button:not(:disabled)")?.focus({ preventScroll: true });
    return () => {
      node.close();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  if (!open) return null;
  return (
    <dialog
      ref={dialog}
      className="filter-modal-dialog"
      aria-label={title ?? t("Filters")}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="filter-modal">
        <header>
          <div>
            <h2><Filter size={17} />{title ?? t("Filters")}</h2>
            {!!activeCount && <span className="filter-count-badge">{activeCount}</span>}
          </div>
          <button type="button" className="filter-modal-close" aria-label={t("Close filters")} onClick={onClose}>
            <X size={17} />
          </button>
        </header>
        <div className="filter-modal-fields">{children}</div>
        <footer>
          <Button variant="secondary" onClick={onClear}>{t("Clear filters")}</Button>
          <Button variant="primary" onClick={onApply}>{t("Apply filters")}</Button>
        </footer>
      </div>
    </dialog>
  );
}
