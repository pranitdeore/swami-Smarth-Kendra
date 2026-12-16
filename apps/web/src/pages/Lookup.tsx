import { useState } from "react";
import type { LookupResponse } from "@shared/types";
import { API_BASE, ApiError, api } from "../api";
import { useI18n } from "../i18n";
import { Alert, Button, Field, StatusBadge, TextInput, readLastLookup } from "../components/ui";

type LookupResult = Partial<LookupResponse>;

export function LookupPage() {
  const { t, date, time, digits, lang, errorText } = useI18n();
  const [reference, setReference] = useState("");
  const [mobile, setMobile] = useState("");
  const [result, setResult] = useState<LookupResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const lastLookup = readLastLookup();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setResult(null);
    if (reference.trim().length < 4) {
      setError("lookup.referenceInvalid");
      return;
    }
    if (mobile.replace(/\D/g, "").length < 10) {
      setError("validation.mobileInvalid");
      return;
    }
    setLoading(true);
    try {
      const query = new URLSearchParams({ reference: reference.trim(), mobile: mobile.trim() });
      const data = await api<LookupResponse>(`/api/v1/public/lookup?${query.toString()}`, { auth: false });
      setResult(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container page" style={{ maxWidth: 760 }}>
      <div className="page-hero">
        <h1>{t("lookup.title")}</h1>
        <p>{t("lookup.subtitle")}</p>
      </div>

      <form className="card stack" onSubmit={submit}>
        <Field label={t("common.reference")} htmlFor="reference" required>
          <TextInput
            id="reference"
            value={reference}
            onChange={(changeEvent) => setReference(changeEvent.target.value.toUpperCase())}
            placeholder={t("lookup.referencePlaceholder")}
            autoComplete="off"
            style={{ fontFamily: "var(--font-mono)" }}
          />
        </Field>
        <Field label={t("common.mobile")} htmlFor="lookup-mobile" required hint={t("form.mobileHint")}>
          <TextInput
            id="lookup-mobile"
            value={mobile}
            onChange={(changeEvent) => setMobile(changeEvent.target.value)}
            placeholder="98220 11101"
            inputMode="numeric"
            autoComplete="tel"
          />
        </Field>
        {error ? <Alert kind="error">{error === "lookup.referenceInvalid" || error === "validation.mobileInvalid" ? t(error) : errorText(error)}</Alert> : null}
        <div className="row">
          <Button type="submit" disabled={loading}>
            {loading ? t("common.loading") : t("lookup.submit")}
          </Button>
          {lastLookup ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setReference(lastLookup.reference);
                setMobile(lastLookup.mobile);
                setError(null);
              }}
            >
              {t("lookup.fillLast")} ({lastLookup.reference})
            </Button>
          ) : null}
        </div>
      </form>

      {result ? (
        <div className="lookup-result stack">
          {result.pahare?.map((booking) => (
            <div key={booking.reference} className="card">
              <div className="row-between">
                <h3 className="card__title" style={{ margin: 0 }}>
                  🕉️ {t("pahare.seva")} · {booking.reference}
                </h3>
                <StatusBadge status={booking.status} />
              </div>
              <div className="detail-list">
                <div className="detail-list__row">
                  <span>{t("common.name")}</span>
                  <span>{booking.devotee?.full_name_mr}</span>
                </div>
                <div className="detail-list__row">
                  <span>{t("common.date")}</span>
                  <span>{date(booking.slot?.slot_date)}</span>
                </div>
                <div className="detail-list__row">
                  <span>{t("common.time")}</span>
                  <span>
                    {digits(time(booking.slot?.start_time))} – {digits(time(booking.slot?.end_time))}
                  </span>
                </div>
                <div className="detail-list__row">
                  <span>{t("common.attendance")}</span>
                  <span>{t(`status.${booking.attendance}` as never)}</span>
                </div>
              </div>
            </div>
          ))}
          {result.parayan?.map((registration) => (
            <div key={registration.reference} className="card">
              <div className="row-between">
                <h3 className="card__title" style={{ margin: 0 }}>
                  📖 {t("parayan.title")} · {registration.reference}
                </h3>
                <StatusBadge status={registration.status} />
              </div>
              <div className="detail-list">
                <div className="detail-list__row">
                  <span>{t("common.name")}</span>
                  <span>{registration.devotee?.full_name_mr}</span>
                </div>
                <div className="detail-list__row">
                  <span>{t("parayan.selectType")}</span>
                  <span>{lang === "mr" ? registration.parayan_type?.name_mr : registration.parayan_type?.name_en}</span>
                </div>
                <div className="detail-list__row">
                  <span>{t("parayan.registrationDate")}</span>
                  <span>{date(registration.registration_date)}</span>
                </div>
              </div>
            </div>
          ))}
          {result.aarti?.map((registration) => (
            <div key={registration.reference} className="card">
              <div className="row-between">
                <h3 className="card__title" style={{ margin: 0 }}>
                  🪔 {t("aarti.title")} · {registration.reference}
                </h3>
                <StatusBadge status={registration.status} />
              </div>
              <div className="detail-list">
                <div className="detail-list__row">
                  <span>{t("common.name")}</span>
                  <span>{registration.devotee?.full_name_mr}</span>
                </div>
                <div className="detail-list__row">
                  <span>{t("common.date")}</span>
                  <span>{date(registration.slot_date)}</span>
                </div>
                <div className="detail-list__row">
                  <span>{t("aarti.selectTime")}</span>
                  <span>
                    {digits(time(registration.aarti_time?.aarti_time))} ·{" "}
                    {lang === "mr" ? registration.aarti_time?.label_mr : registration.aarti_time?.label_en}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <p className="small muted center mt-6">{t("lookup.help")}</p>
      <p className="tiny muted center">API: {API_BASE || "same origin"}</p>
    </div>
  );
}
