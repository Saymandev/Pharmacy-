"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertTriangle, Check, CircleAlert, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-provider";
import "./toast-provider.css";

export type ToastVariant = "success" | "error" | "warning";

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
  values?: Record<string, string | number>;
  durationMs: number;
}

interface ToastContextValue {
  notify: (
    message: string,
    variant: ToastVariant,
    options?: { values?: Record<string, string | number>; durationMs?: number },
  ) => void;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const DEFAULT_DURATION_MS = 5000;
const ERROR_DURATION_MS = 8000;
const MAX_TOASTS = 3;

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastsRef = useRef<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, number>());

  useEffect(() => {
    toastsRef.current = toasts;
  }, [toasts]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => window.clearTimeout(timer));
      pending.clear();
    };
  }, []);

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback(
    (
      message: string,
      variant: ToastVariant,
      options?: { values?: Record<string, string | number>; durationMs?: number },
    ) => {
      if (!message) return;
      const durationMs =
        options?.durationMs ?? (variant === "error" ? ERROR_DURATION_MS : DEFAULT_DURATION_MS);
      const existing = toastsRef.current.find(
        (toast) => toast.message === message && toast.variant === variant,
      );
      if (existing) {
        const timer = timers.current.get(existing.id);
        if (timer !== undefined) window.clearTimeout(timer);
        timers.current.set(
          existing.id,
          window.setTimeout(() => dismiss(existing.id), durationMs),
        );
        setToasts((current) =>
          current.map((toast) =>
            toast.id === existing.id ? { ...toast, values: options?.values, durationMs } : toast,
          ),
        );
        return;
      }
      const id = nextId.current++;
      timers.current.set(
        id,
        window.setTimeout(() => dismiss(id), durationMs),
      );
      setToasts((current) => [
        ...current.slice(-(MAX_TOASTS - 1)),
        { id, message, variant, values: options?.values, durationMs },
      ]);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ notify, dismiss }), [notify, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div className="pharmacy-toast-stack">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pharmacy-toast pharmacy-toast-${toast.variant}`}
              role={toast.variant === "error" ? "alert" : "status"}
            >
              {toast.variant === "success" ? (
                <Check size={17} aria-hidden="true" />
              ) : toast.variant === "warning" ? (
                <AlertTriangle size={17} aria-hidden="true" />
              ) : (
                <CircleAlert size={17} aria-hidden="true" />
              )}
              <span>{t(toast.message, toast.values)}</span>
              <button type="button" onClick={() => dismiss(toast.id)} aria-label={t("Dismiss message")}>
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
