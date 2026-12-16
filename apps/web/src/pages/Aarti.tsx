import { useCallback, useEffect, useMemo, useState } from "react";
import type { AartiCalendar, AartiConfirmation, AartiDay } from "@shared/types";
import { ApiError, api, publicWsUrl } from "../api";
import { useI18n } from "../i18n";
import { Alert, Button, LinkButton, LoadingBlock, ReferenceBox, Select, StatusBadge, Stepper } from "../components/ui";
import { AartiCalendar as Calendar } from "../components/AartiCalendar";
import { PersonFields } from "../components/PersonFields";
import { usePublicInfo } from "../lib/hooks";
import { emptyPerson, personPayload, validatePerson, type PersonValues } from "../lib/validation";

/** Re-render whenever management changes an Aarti booking (no login needed). */
function usePublicRevisions(): number {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let stopped = false;
    let socket: WebSocket | null = null;
    let retry: number | undefined;
    let attempts = 0;
    const connect = () => {
      if (stopped) return;
      socket = new WebSocket(publicWsUrl());
      socket.onopen = () => {
        attempts = 0;
      };
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as { type?: string };
          if (message.type && message.type !== "pong" && message.type !== "connected") {
            setRevision((value) => value + 1);
          }
        } catch {
          /* ignore malformed frames */
        }
      };
      socket.onclose = () => {
        if (stopped) return;
        retry = window.setTimeout(connect, Math.min(15000, 1000 * 2 ** attempts));
        attempts += 1;
      };
      socket.onerror = () => socket?.close();
    };
    connect();
    const onVisible = () => document.visibilityState === "visible" && setRevision((value) => value + 1);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      if (retry) window.clearTimeout(retry);
      document.removeEventListener("visibilitychange", onVisible);
      socket?.close();
    };
  }, []);
  return revision;
}

export function AartiPage() {
  const { t, lang, time, digits, errorText } = useI18n();
  const { events, loading } = usePublicInfo();
  const revision = usePublicRevisions();

  const [eventId, setEventId] = useState<number | null>(null);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [calendar, setCalendar] = useState<AartiCalendar | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [day, setDay] = useState<AartiDay | null>(null);
  const [dayLoading, setDayLoading] = useState(false);
  const [timeId, setTimeId] = useState<number | null>(null);
  const [persons, setPersons] = useState<PersonValues>(emptyPerson);
  const [errors, setErrors] = useState<Partial<Record<keyof PersonValues, never>>>({});
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<AartiConfirmation | null>(null);
  const [refresh, setRefresh] = useState(0);

  const event = useMemo(() => events.find((item) => item.id === eventId) ?? null, [events, eventId]);

  useEffect(() => {
    if (!eventId && events.length > 0) {
      setEventId(events[0].id);
    }
  }, [events, eventId]);

  useEffect(() => {
    if (!event) return;
    const today = new Date().toISOString().slice(0, 10);
    if (!selectedDate) {
      setSelectedDate(today < event.start_date ? event.start_date : today > event.end_date ? event.end_date : today);
    }
  }, [event, selectedDate]);

  useEffect(() => {
    if (!event) return;
    const start = new Date(`${event.start_date}T00:00:00`);
    const current = new Date(Date.UTC(year, month - 1, 1));
    if (current < new Date(Date.UTC(start.getFullYear(), start.getMonth(), 1))) {
      setYear(start.getFullYear());
      setMonth(start.getMonth() + 1);
    }
  }, [event, year, month]);

  useEffect(() => {
    if (!eventId) return;
    let alive = true;
    api<AartiCalendar>(`/api/v1/public/aarti/calendar?event_id=${eventId}&year=${year}&month=${month}`, {
      auth: false,
    })
      .then((data) => alive && setCalendar(data))
      .catch(() => alive && setCalendar(null));
    return () => {
      alive = false;
    };
  }, [eventId, year, month, refresh, revision]);

  useEffect(() => {
    if (!eventId || !selectedDate) return;
    let alive = true;
    setDayLoading(true);
    setTimeId(null);
    api<AartiDay>(`/api/v1/public/aarti/day?event_id=${eventId}&date=${selectedDate}`, { auth: false })
      .then((data) => alive && setDay(data))
      .catch(() => alive && setDay(null))
      .finally(() => alive && setDayLoading(false));
    return () => {
      alive = false;
    };
  }, [eventId, selectedDate, refresh, revision]);

  const changePerson = (key: keyof PersonValues, value: string) => {
    setPersons((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined as never }));
  };

  const selectedSlot = day?.slots.find((slot) => slot.aarti_time_id === timeId) ?? null;

  const displayDate = selectedDate
    ? new Intl.DateTimeFormat(lang === "mr" ? "mr-IN" : "en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${selectedDate}T00:00:00Z`))
    : "";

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
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
      if (err instanceof ApiError && err.status === 409) {
        setRefresh((value) => value + 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetBooking = () => {
    setConfirmation(null);
    setPersons(emptyPerson);
    setTimeId(null);
    setStep(0);
    setRefresh((value) => value + 1);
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
        <Alert kind="info">{t("home.noEvents")}</Alert>
      </div>
    );
  }

  const statusLabel = (status: "available" | "partial" | "full" | "closed") =>
    t(
      status === "closed"
        ? "aarti.legendClosed"
        : status === "full"
          ? "aarti.legendFull"
          : status === "partial"
            ? "aarti.legendPartial"
            : "aarti.legendAvailable",
    );

  return (
    <div className="container page" style={{ maxWidth: 920 }}>
      <div className="page-hero">
        <h1>{t("aarti.title")}</h1>
        <p>{t("aarti.subtitle")}</p>
      </div>

      {events.length > 1 ? (
        <div className="filter-bar" style={{ background: "transparent", padding: 0, border: 0 }}>
          <div className="field" style={{ flex: 1 }}>
            <span className="label">{t("common.event")}</span>
            <Select
              value={eventId ?? ""}
              onChange={(changeEvent) => {
                setEventId(Number(changeEvent.target.value));
                setSelectedDate("");
                setStep(0);
              }}
            >
              {events.map((item) => (
                <option key={item.id} value={item.id}>
                  {lang === "mr" ? item.name_mr : item.name_en}
                </option>
              ))}
            </Select>
          </div>
        </div>
      ) : null}

      <Stepper
        steps={[
          { key: "time", label: t("aarti.selectTime") },
          { key: "person", label: t("form.stepName") },
          { key: "review", label: t("form.stepReview") },
          { key: "confirm", label: t("form.stepConfirm") },
        ]}
        current={step}
      />

      <div className="stack">
        {step === 0 ? (
          <>
            <Calendar
              year={year}
              month={month}
              days={calendar?.days ?? []}
              selected={selectedDate}
              onSelect={(value) => {
                setSelectedDate(value);
                setTimeId(null);
                setError(null);
              }}
              onMonth={(nextYear, nextMonth) => {
                setYear(nextYear);
                setMonth(nextMonth);
              }}
            />

            <section className="card">
              <div className="aarti-day-head">
                <div>
                  <span className="tiny muted">{t("aarti.selectedDay")}</span>
                  <h2>{displayDate || t("aarti.selectDate")}</h2>
                </div>
                {day ? <span className={`badge badge--${day.status === "closed" ? "neutral" : day.status === "full" ? "danger" : day.status === "partial" ? "warning" : "success"}`}>{statusLabel(day.status)}</span> : null}
              </div>

              {dayLoading ? <LoadingBlock /> : null}

              {!dayLoading && day && !day.is_open ? (
                <Alert kind="info">{t("aarti.closedDay")}</Alert>
              ) : null}

              {!dayLoading && day && day.is_open ? (
                <>
                  <p className="small muted">
                    {t("aarti.dayTotals", { booked: digits(String(day.booked)), capacity: digits(String(day.capacity)) })}
                  </p>
                  <div className="aarti-slot-list">
                    {day.slots.map((slot) => {
                      const disabled = slot.available === 0;
                      const isSelected = timeId === slot.aarti_time_id;
                      return (
                        <button
                          key={slot.aarti_time_id}
                          type="button"
                          className={`aarti-slot ${disabled ? "aarti-slot--full" : ""} ${isSelected ? "is-selected" : ""}`.trim()}
                          disabled={disabled}
                          aria-pressed={isSelected}
                          onClick={() => setTimeId(slot.aarti_time_id)}
                        >
                          <span className="aarti-slot__time">{digits(time(slot.aarti_time))}</span>
                          <span className="aarti-slot__body">
                            <span className="aarti-slot__label">{lang === "mr" ? slot.label_mr : slot.label_en}</span>
                            {slot.devotee_names.length ? (
                              <span className="aarti-slot__names">
                                {t("aarti.bookedBy")}: {slot.devotee_names.join(", ")}
                              </span>
                            ) : null}
                          </span>
                          <span className="aarti-slot__side">
                            <span className={`badge badge--${slot.status === "full" ? "danger" : slot.status === "partial" ? "warning" : "success"}`}>
                              {statusLabel(slot.status)}
                            </span>
                            {slot.available > 0 ? (
                              <span className="aarti-slot__left">
                                {t("aarti.slotLeft", { count: digits(String(slot.available)) })}
                              </span>
                            ) : null}
                          </span>
                          {isSelected ? <span className="aarti-slot__check">✓</span> : null}
                        </button>
                      );
                    })}
                  </div>
                  <p className="tiny muted mt-4 mb-0">{t("aarti.honorNote")}</p>
                </>
              ) : null}

              <div className="row-between mt-6">
                <span />
                <Button disabled={!timeId} onClick={() => setStep(1)}>
                  {t("common.next")} →
                </Button>
              </div>
            </section>
          </>
        ) : null}

        {step === 1 ? (
          <section className="card stack">
            <h2 className="card__title">{t("form.stepName")}</h2>
            <p className="small muted mb-0">
              {displayDate} · {digits(time(selectedSlot?.aarti_time))}
            </p>
            <PersonFields values={persons} errors={errors} onChange={changePerson} showFamily />
            <div className="row-between mt-4">
              <Button variant="ghost" onClick={() => setStep(0)}>
                ← {t("common.previous")}
              </Button>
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
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="card stack">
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
                    <span>{displayDate}</span>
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
            <div className="row-between mt-2">
              <Button variant="ghost" onClick={() => setStep(1)}>
                ← {t("common.previous")}
              </Button>
              <Button onClick={submit} disabled={submitting}>
                {submitting ? t("common.saving") : t("common.confirm")}
              </Button>
            </div>
          </section>
        ) : null}

        {step === 3 && confirmation ? (
          <section className="confirm-card">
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
                <span>{t("common.date")}</span>
                <span>{displayDate}</span>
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
              <div className="detail-list__row">
                <span>{t("common.status")}</span>
                <span><StatusBadge status={confirmation.registration.status} /></span>
              </div>
            </div>
            <div className="confirm-actions">
              <Button variant="secondary" onClick={resetBooking}>
                {t("form.another")}
              </Button>
              <LinkButton to="/">
                {t("form.goHome")}
              </LinkButton>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
