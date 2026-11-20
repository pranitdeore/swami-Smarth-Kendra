import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { AartiConfirmation, AartiSlot } from "@shared/types";
import { ApiError, api } from "../api";
import { useI18n } from "../i18n";
import { Alert, Button, EmptyState, LoadingBlock, Stepper } from "../components/ui";
import { PersonFields } from "../components/PersonFields";
import { usePublicInfo } from "../lib/hooks";
import { emptyPerson, personPayload, validatePerson, type PersonValues } from "../lib/validation";

function dateRange(start: string, end: string): string[] {
  const out: string[] = [];
  const cursor = new Date(`${start}T00:00:00`);
  const last = new Date(`${end}T00:00:00`);
  while (cursor <= last && out.length < 60) {
    const iso = cursor.toISOString().slice(0, 10);
    out.push(iso);
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

export function AartiPage() {
  const { t, lang, date, time, digits, errorText } = useI18n();
  const { events, loading } = usePublicInfo();
  const [eventId, setEventId] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [slots, setSlots] = useState<AartiSlot[]>([]);
  const [timeId, setTimeId] = useState<number | null>(null);
  const [persons, setPersons] = useState<PersonValues>(emptyPerson);
  const [errors, setErrors] = useState<Partial<Record<keyof PersonValues, never>>>({});
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<AartiConfirmation | null>(null);

  const event = useMemo(() => events.find((item) => item.id === eventId) ?? null, [events, eventId]);
  const dates = useMemo(
    () => (event ? dateRange(event.start_date, event.end_date) : []),
    [event],
  );

  useEffect(() => {
    if (!eventId && events.length > 0) setEventId(events[0].id);
  }, [events, eventId]);

  useEffect(() => {
    if (event && !selectedDate) setSelectedDate(event.start_date);
  }, [event, selectedDate]);

  useEffect(() => {
    if (!eventId || !selectedDate) return;
    let alive = true;
    setSlots([]);
    setTimeId(null);
    api<AartiSlot[]>(`/api/v1/public/aarti/slots?event_id=${eventId}&date=${selectedDate}`, { auth: false })
      .then((rows) => alive && setSlots(rows))
      .catch(() => alive && setSlots([]));
    return () => {
      alive = false;
    };
  }, [eventId, selectedDate]);

  const changePerson = (key: keyof PersonValues, value: string) => {
    setPersons((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined as never }));
  };

  const selectedSlot = slots.find((slot) => slot.aarti_time_id === timeId) ?? null;

  const submit = async () => {
    if (!eventId || !timeId || !selectedDate) return;
    setSubmitting(true);
    setError(null);
    try {
      const response = await api<AartiConfirmation>("/api/v1/public/aarti/registrations", {
        method: "POST",
        body: {
          event_id: eventId,
          aarti_time_id: timeId,
          slot_date: selectedDate,
          devotee: personPayload(persons),
          family_members: Number(persons.family_members) || 0,
          notes: persons.notes.trim() || null,
        },
        auth: false,
      });
      setConfirmation(response);
      setStep(3);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
      if (err instanceof ApiError && err.status === 409) {
        setSlots((prev) => prev.filter((slot) => slot.aarti_time_id !== timeId));
      }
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
          <h1>{t("aarti.title")}</h1>
          <p>{t("aarti.subtitle")}</p>
        </div>
        <EmptyState icon="🪔" title={t("home.noEvents")} />
      </div>
    );
  }

  return (
    <div className="container page">
      <div className="page-hero">
        <h1>{t("aarti.title")}</h1>
        <p>{t("aarti.subtitle")}</p>
      </div>
      <Stepper
        steps={[
          { key: "time", label: t("aarti.selectTime") },
          { key: "person", label: t("form.stepName") },
          { key: "review", label: t("form.stepReview") },
          { key: "confirm", label: t("form.stepConfirm") },
        ]}
        current={step}
      />

      <div className="card">
        {step === 0 ? (
          <div className="stack">
            <div className="row-between">
              <h2 className="card__title">{t("aarti.selectTime")}</h2>
              <span className="badge badge--info">{lang === "mr" ? event?.name_mr : event?.name_en}</span>
            </div>
            <div className="date-grid">
              {dates.map((day) => (
                <button
                  key={day}
                  type="button"
                  className={`date-pill ${selectedDate === day ? "is-selected" : ""}`.trim()}
                  onClick={() => setSelectedDate(day)}
                >
                  <strong>{date(day).split(" ")[0]}</strong>
                  <small>{date(day).split(" ").slice(1).join(" ")}</small>
                </button>
              ))}
            </div>
            <p className="small muted mb-0">{t("aarti.honorNote")}</p>
            {slots.length === 0 ? <Alert kind="warning">{t("aarti.noSlots")}</Alert> : null}
            <div className="grid grid-3">
              {slots.map((slot) => (
                <button
                  key={slot.aarti_time_id}
                  type="button"
                  className={`slot ${timeId === slot.aarti_time_id ? "is-selected" : ""}`.trim()}
                  onClick={() => setTimeId(slot.aarti_time_id)}
                  aria-pressed={timeId === slot.aarti_time_id}
                >
                  <span className="slot__time">{digits(time(slot.aarti_time))}</span>
                  <span className="slot__meta">
                    {lang === "mr" ? slot.label_mr : slot.label_en} · {t("pahare.available")}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="stack">
            <h2 className="card__title">{t("form.stepName")}</h2>
            <PersonFields values={persons} errors={errors} onChange={changePerson} showFamily />
          </div>
        ) : null}

        {step === 2 ? (
          <div className="stack">
            <h2 className="card__title">{t("form.reviewTitle")}</h2>
            <div className="review-grid">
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
                    <span>{t("common.familyMembers")}</span>
                    <span>{digits(persons.family_members || "0")}</span>
                  </div>
                </div>
              </div>
              <div className="card card--cream card--tight">
                <div className="detail-list" style={{ margin: 0 }}>
                  <div className="detail-list__row">
                    <span>{t("common.event")}</span>
                    <span>{lang === "mr" ? event?.name_mr : event?.name_en}</span>
                  </div>
                  <div className="detail-list__row">
                    <span>{t("common.date")}</span>
                    <span>{date(selectedDate)}</span>
                  </div>
                  <div className="detail-list__row">
                    <span>{t("aarti.selectTime")}</span>
                    <span>
                      {digits(time(selectedSlot?.aarti_time))} ·{" "}
                      {lang === "mr" ? selectedSlot?.label_mr : selectedSlot?.label_en}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            {error ? <Alert kind="error">{errorText(error)}</Alert> : null}
          </div>
        ) : null}

        {step === 3 && confirmation ? (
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
            <div className="reference-box">{confirmation.reference}</div>
            <div className="detail-list">
              <div className="detail-list__row">
                <span>{t("common.date")}</span>
                <span>{date(confirmation.registration.slot_date)}</span>
              </div>
              <div className="detail-list__row">
                <span>{t("aarti.selectTime")}</span>
                <span>
                  {digits(time(confirmation.registration.aarti_time?.aarti_time))} ·{" "}
                  {lang === "mr"
                    ? confirmation.registration.aarti_time?.label_mr
                    : confirmation.registration.aarti_time?.label_en}
                </span>
              </div>
              <div className="detail-list__row">
                <span>{t("form.fullNameMr")}</span>
                <span>{confirmation.registration.devotee?.full_name_mr}</span>
              </div>
            </div>
            <div className="confirm-actions">
              <Button
                variant="secondary"
                onClick={() => {
                  setConfirmation(null);
                  setPersons(emptyPerson);
                  setTimeId(null);
                  setStep(0);
                }}
              >
                {t("form.another")}
              </Button>
              <Link to="/" className="btn btn-primary">
                {t("form.goHome")}
              </Link>
            </div>
          </div>
        ) : null}

        {step < 3 ? (
          <div className="row-between mt-6">
            <Button variant="ghost" onClick={() => setStep((value) => Math.max(0, value - 1))} disabled={step === 0}>
              ← {t("common.previous")}
            </Button>
            {step === 0 ? (
              <Button disabled={!timeId} onClick={() => setStep(1)}>
                {t("common.next")} →
              </Button>
            ) : step === 1 ? (
              <Button
                onClick={() => {
                  const found = validatePerson(persons);
                  if (Object.keys(found).length) {
                    setErrors(found as never);
                    return;
                  }
                  setStep(2);
                }}
              >
                {t("common.next")} →
              </Button>
            ) : (
              <Button onClick={submit} disabled={submitting}>
                {submitting ? t("common.saving") : t("common.confirm")}
              </Button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
