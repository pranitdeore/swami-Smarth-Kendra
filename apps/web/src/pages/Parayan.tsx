import { useEffect, useMemo, useState } from "react";
import type { ParayanConfirmation, ParayanType } from "@shared/types";
import { ApiError, api } from "../api";
import { useI18n } from "../i18n";
import { Alert, Button, EmptyState, LinkButton, LoadingBlock, ReferenceBox, Stepper } from "../components/ui";
import { PersonFields } from "../components/PersonFields";
import { usePublicInfo } from "../lib/hooks";
import { emptyPerson, personPayload, validatePerson, type PersonValues } from "../lib/validation";

export function ParayanPage() {
  const { t, lang, date, digits, errorText } = useI18n();
  const { events, loading } = usePublicInfo();
  const [eventId, setEventId] = useState<number | null>(null);
  const [types, setTypes] = useState<ParayanType[]>([]);
  const [typeId, setTypeId] = useState<number | null>(null);
  const [persons, setPersons] = useState<PersonValues>(emptyPerson);
  const [errors, setErrors] = useState<Partial<Record<keyof PersonValues, never>>>({});
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<ParayanConfirmation | null>(null);

  const event = useMemo(() => events.find((item) => item.id === eventId) ?? null, [events, eventId]);

  useEffect(() => {
    if (!eventId && events.length > 0) setEventId(events[0].id);
  }, [events, eventId]);

  useEffect(() => {
    if (!eventId) return;
    api<ParayanType[]>(`/api/v1/public/parayan/types?event_id=${eventId}`, { auth: false })
      .then((rows) => {
        setTypes(rows);
        setTypeId(rows[0]?.id ?? null);
      })
      .catch(() => setTypes([]));
  }, [eventId]);

  const selectedType = types.find((type) => type.id === typeId) ?? null;
  const changePerson = (key: keyof PersonValues, value: string) => {
    setPersons((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined as never }));
  };

  const submit = async () => {
    if (!eventId || !typeId) return;
    setSubmitting(true);
    setError(null);
    try {
      const response = await api<ParayanConfirmation>("/api/v1/public/parayan/registrations", {
        method: "POST",
        body: {
          event_id: eventId,
          parayan_type_id: typeId,
          devotee: personPayload(persons),
          notes: persons.notes.trim() || null,
        },
        auth: false,
      });
      setConfirmation(response);
      setStep(2);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="container page">
        <LoadingBlock />
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="container page">
        <div className="page-hero">
          <h1>{t("parayan.title")}</h1>
          <p>{t("parayan.subtitle")}</p>
        </div>
        <EmptyState icon="📖" title={t("home.noEvents")} />
      </div>
    );
  }

  return (
    <div className="container page">
      <div className="page-hero">
        <h1>{t("parayan.title")}</h1>
        <p>{t("parayan.subtitle")}</p>
      </div>
      <Stepper
        steps={[
          { key: "person", label: t("form.stepName") },
          { key: "details", label: t("parayan.selectType") },
          { key: "confirm", label: t("form.stepConfirm") },
        ]}
        current={Math.min(step, 2)}
      />

      <div className="card">
        {step === 0 ? (
          <div className="stack">
            <h2 className="card__title">{t("form.stepName")}</h2>
            <PersonFields values={persons} errors={errors} onChange={changePerson} />
          </div>
        ) : null}

        {step === 1 ? (
          <div className="stack">
            <div className="row-between">
              <h2 className="card__title">{t("parayan.selectType")}</h2>
              <span className="badge badge--info">
                {lang === "mr" ? event?.name_mr : event?.name_en}
              </span>
            </div>
            {types.length === 0 ? (
              <Alert kind="warning">{t("home.noEvents")}</Alert>
            ) : (
              <div className="grid grid-3">
                {types.map((type) => (
                  <button
                    key={type.id}
                    type="button"
                    className={`slot ${typeId === type.id ? "is-selected" : ""}`.trim()}
                    onClick={() => setTypeId(type.id)}
                    aria-pressed={typeId === type.id}
                  >
                    <span className="slot__time">{lang === "mr" ? type.name_mr : type.name_en}</span>
                    <span className="slot__meta">{date(event?.start_date)}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="card card--cream card--tight">
              <div className="detail-list" style={{ margin: 0 }}>
                <div className="detail-list__row">
                  <span>{t("common.name")}</span>
                  <span>{persons.full_name_mr}</span>
                </div>
                <div className="detail-list__row">
                  <span>{t("common.mobile")}</span>
                  <span>{digits(persons.mobile)}</span>
                </div>
                <div className="detail-list__row">
                  <span>{t("common.village")}</span>
                  <span>{persons.village}</span>
                </div>
                <div className="detail-list__row">
                  <span>{t("parayan.selectType")}</span>
                  <span>{selectedType ? (lang === "mr" ? selectedType.name_mr : selectedType.name_en) : "—"}</span>
                </div>
              </div>
            </div>
            {error ? <Alert kind="error">{errorText(error)}</Alert> : null}
          </div>
        ) : null}

        {step === 2 && confirmation ? (
          <div className="confirm-card">
            <img
              className="confirm-logo"
              src="/assets/branding/swami-samarth-logo.webp"
              alt="श्री स्वामी समर्थ"
              width={236}
              height={419}
            />
            <div className="confirm-card__tick">✓</div>
            <h2>{t("form.confirmTitle")}</h2>
            <p className="muted">{lang === "mr" ? confirmation.message_mr : confirmation.message_en}</p>
            <ReferenceBox
              reference={confirmation.reference}
              mobile={confirmation.registration.devotee?.mobile ?? persons.mobile}
            />
            <div className="detail-list">
              <div className="detail-list__row">
                <span>{t("common.event")}</span>
                <span>{lang === "mr" ? event?.name_mr : event?.name_en}</span>
              </div>
              <div className="detail-list__row">
                <span>{t("form.fullNameMr")}</span>
                <span>{confirmation.registration.devotee?.full_name_mr}</span>
              </div>
              <div className="detail-list__row">
                <span>{t("parayan.selectType")}</span>
                <span>
                  {lang === "mr"
                    ? confirmation.registration.parayan_type?.name_mr
                    : confirmation.registration.parayan_type?.name_en}
                </span>
              </div>
              <div className="detail-list__row">
                <span>{t("common.status")}</span>
                <span>{t("status.registered")}</span>
              </div>
            </div>
            <div className="confirm-actions">
              <Button
                variant="secondary"
                onClick={() => {
                  setConfirmation(null);
                  setPersons(emptyPerson);
                  setStep(0);
                }}
              >
                {t("form.another")}
              </Button>
              <LinkButton to="/">
                {t("form.goHome")}
              </LinkButton>
            </div>
          </div>
        ) : null}

        {step < 2 ? (
          <div className="row-between mt-6">
            <Button variant="ghost" onClick={() => setStep((value) => Math.max(0, value - 1))} disabled={step === 0}>
              ← {t("common.previous")}
            </Button>
            {step === 0 ? (
              <Button
                onClick={() => {
                  const found = validatePerson(persons);
                  if (Object.keys(found).length) {
                    setErrors(found as never);
                    return;
                  }
                  setStep(1);
                }}
              >
                {t("common.next")} →
              </Button>
            ) : (
              <Button onClick={submit} disabled={submitting || !typeId}>
                {submitting ? t("common.saving") : t("common.confirm")}
              </Button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
