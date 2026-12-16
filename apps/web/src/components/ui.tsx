import { useEffect, useId, useState } from "react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { ArrowRight, Check, Copy } from "lucide-react";
import { useI18n } from "../i18n";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "lg";

function btnClasses(variant: ButtonVariant, size?: ButtonSize, block?: boolean, className = "") {
  return [
    "btn",
    `btn-${variant}`,
    size ? `btn-${size}` : "",
    block ? "btn-block" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

function BtnFlowContent({ children }: { children: ReactNode }) {
  return (
    <>
      <span className="btn-flow__idle">{children}</span>
      <span className="btn-flow__hover" aria-hidden="true">
        <span>{children}</span>
        <ArrowRight className="btn-flow__arrow" size={16} />
      </span>
    </>
  );
}

export function Button({
  variant = "primary",
  size,
  block,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
}) {
  return (
    <button className={btnClasses(variant, size, block, className)} {...props}>
      <BtnFlowContent>{children}</BtnFlowContent>
    </button>
  );
}

export function LinkButton({
  variant = "primary",
  size,
  block,
  className = "",
  children,
  ...props
}: LinkProps & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
}) {
  return (
    <Link className={btnClasses(variant, size, block, className)} {...props}>
      <BtnFlowContent>{children}</BtnFlowContent>
    </Link>
  );
}

export function Field({
  label,
  htmlFor,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label className="label" htmlFor={htmlFor}>
        {label}
        {required ? <span className="req">*</span> : null}
      </label>
      {children}
      {error ? <span className="field-error">{error}</span> : null}
      {!error && hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  );
}

export function TextInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`input ${className}`.trim()} {...props} />;
}

export function TextArea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`textarea ${className}`.trim()} {...props} />;
}

export function Select({ className = "", children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`select ${className}`.trim()} {...props}>
      {children}
    </select>
  );
}

export function Card({
  children,
  className = "",
  title,
  hint,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  hint?: string;
}) {
  return (
    <section className={`card ${className}`.trim()}>
      {title ? (
        <header className="card__header">
          <h2 className="card__title">{title}</h2>
          {hint ? <p className="card__hint">{hint}</p> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

const STATUS_VARIANT: Record<string, string> = {
  registered: "success",
  active: "success",
  present: "success",
  completed: "info",
  cancelled: "danger",
  absent: "danger",
  draft: "neutral",
  pending: "warning",
  changed: "warning",
  available: "success",
  few: "warning",
  full: "danger",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const { t } = useI18n();
  const variant = STATUS_VARIANT[status] ?? "neutral";
  const key = `status.${status}`;
  const translated = t(key as never) as string;
  return <span className={`badge badge--${variant}`}>{label ?? (translated === key ? status : translated)}</span>;
}

export function Spinner({ large }: { large?: boolean }) {
  return <span className={`spinner ${large ? "spinner--lg" : ""}`.trim()} role="status" />;
}

export function LoadingBlock({ text }: { text?: string }) {
  const { t } = useI18n();
  return (
    <div className="loading-block">
      <img
        className="loading-logo"
        src="/assets/branding/swami-samarth-logo.webp"
        alt="श्री स्वामी समर्थ"
        width={30}
        height={53}
      />
      <Spinner />
      <span>{text ?? t("common.loading")}</span>
    </div>
  );
}

export function EmptyState({
  icon = "🪔",
  title,
  text,
  action,
}: {
  icon?: string;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon" aria-hidden="true">
        {icon}
      </span>
      <h3>{title}</h3>
      {text ? <p className="muted small">{text}</p> : null}
      {action}
    </div>
  );
}

export function Alert({
  kind = "info",
  children,
  onRetry,
}: {
  kind?: "info" | "success" | "error" | "warning";
  children: ReactNode;
  onRetry?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className={`alert alert--${kind}`} role={kind === "error" ? "alert" : "status"}>
      <span>{children}</span>
      {onRetry ? (
        <Button type="button" variant="ghost" size="sm" onClick={onRetry}>
          {t("common.retry")}
        </Button>
      ) : null}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  footer?: ReactNode;
}) {
  const { t } = useI18n();
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className={`modal ${wide ? "modal--wide" : ""}`.trim()} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="modal__header">
          <h2 className="modal__title" id={titleId}>
            {title}
          </h2>
          <button type="button" className="modal__close" onClick={onClose} aria-label={t("common.close")}>
            ×
          </button>
        </header>
        {children}
        {footer ? <div className="row" style={{ justifyContent: "flex-end", marginTop: "1rem" }}>{footer}</div> : null}
      </div>
    </div>
  );
}

export function Stepper({
  steps,
  current,
}: {
  steps: { key: string; label: string }[];
  current: number;
}) {
  const { t } = useI18n();
  return (
    <nav className="stepper" aria-label={t("form.step")}>
      {steps.map((step, index) => (
        <div
          key={step.key}
          className={`stepper__item ${index === current ? "is-current" : ""} ${index < current ? "is-done" : ""}`.trim()}
        >
          <span className="stepper__num">{index < current ? "✓" : index + 1}</span>
          <span>{step.label}</span>
        </div>
      ))}
    </nav>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const { t, digits } = useI18n();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) {
    return (
      <p className="muted small" style={{ marginTop: "0.5rem" }}>
        {t("common.total")}: {digits(String(total))}
      </p>
    );
  }
  return (
    <div className="pagination no-print">
      <span className="muted small">
        {t("common.page")} {digits(String(page))} {t("common.of")} {digits(String(pages))} · {digits(String(total))}{" "}
        {t("common.rows")}
      </span>
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        {t("common.previous")}
      </Button>
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        {t("common.next")}
      </Button>
    </div>
  );
}

export function LanguageSwitch() {
  const { lang, setLang } = useI18n();
  return (
    <div className="lang-switch" role="group" aria-label="भाषा / Language">
      <button type="button" aria-pressed={lang === "mr"} onClick={() => setLang("mr")}>
        मराठी
      </button>
      <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>
        English
      </button>
      <button
        type="button"
        className="lang-switch__toggle"
        onClick={() => setLang(lang === "mr" ? "en" : "mr")}
        aria-label={lang === "mr" ? "Switch to English" : "मराठीत बदला"}
      >
        {lang === "mr" ? "EN" : "मराठी"}
      </button>
    </div>
  );
}

const LAST_LOOKUP_KEY = "ssm_last_lookup";

export function readLastLookup(): { reference: string; mobile: string } | null {
  try {
    const raw = localStorage.getItem(LAST_LOOKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { reference?: unknown; mobile?: unknown };
    if (typeof parsed.reference === "string" && typeof parsed.mobile === "string") {
      return { reference: parsed.reference, mobile: parsed.mobile };
    }
  } catch {
    // Ignore storage errors in private browsing.
  }
  return null;
}

export function ReferenceBox({ reference, mobile }: { reference: string; mobile?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!reference || !mobile) return;
    try {
      localStorage.setItem(LAST_LOOKUP_KEY, JSON.stringify({ reference, mobile }));
    } catch {
      // Ignore storage errors in private browsing.
    }
  }, [reference, mobile]);

  const copyRef = async () => {
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable; user can still select text manually.
    }
  };

  return (
    <div className="reference-wrap">
      <div className="reference-box">{reference}</div>
      <Button type="button" variant="secondary" size="sm" onClick={() => void copyRef()}>
        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        {copied ? t("form.copiedRef") : t("form.copyRef")}
      </Button>
    </div>
  );
}

/** Form state that survives re-renders and reports validation errors. */
export function useFormState<T extends Record<string, string>>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({});
  const setValue = (key: keyof T, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };
  return { values, setValue, setValues, errors, setErrors };
}
