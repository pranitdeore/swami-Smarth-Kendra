import { useEffect, useMemo, useState } from "react";
import type { BookingConfirmation, PahareSlot } from "@shared/types";
import { ApiError, api } from "../api";
import { useI18n } from "../i18n";
import { Alert, Button, EmptyState, LinkButton, LoadingBlock, ReferenceBox, Select, Stepper } from "../components/ui";
import { PersonFields } from "../components/PersonFields";
import { usePublicInfo, useSlots } from "../lib/hooks";
import { emptyPerson, personPayload, validatePerson, type PersonValues } from "../lib/validation";

const STEPS = ["form.stepName", "form.stepDate", "form.stepTime", "form.stepReview", "form.stepConfirm"] as const;

type Gender = "male" | "female";

function minutesOf(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

function matchesGender(start: string, end: string, gender: Gender): boolean {
  const from = minutesOf(start);
  const to = minutesOf(end);
  if (gender === "female") return from >= 8 * 60 && from < to && to <= 20 * 60;
  return from >= 20 * 60 || to <= 8 * 60;
}

function maleOrder(a: PahareSlot, b: PahareSlot): number {
  const key = (value: string) =>
    minutesOf(value) >= 20 * 60 ? minutesOf(value) : minutesOf(value) + 24 * 60;
  return key(a.start_time) - key(b.start_time);
}

export function PaharePage() {
  const { t, lang, date, time, digits, errorText } = useI18n();
  const { events, loading } = usePublicInfo();
  const [eventId, setEventId] = useState<number | null>(null);
  const [step, setStep] = useState(0);
  const [person, setPerson] = useState<PersonValues>(emptyPerson);
  const [errors, setErrors] = useState<Partial<Record<keyof PersonValues, never>>>({});
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [slotId, setSlotId] = useState<number | null>(null);
  const [gender, setGender] = useState<Gender | "">("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const event = useMemo(() => events.find((item) => item.id === eventId) ?? null, [events, eventId]);
  const { slots, dates, loading: slotsLoading } = useSlots(eventId, selectedDate || null, gender || null);
  const genderSlots = useMemo(() => {
    if (!gender) return [];
    const filtered = slots.filter((slot) => matchesGender(slot.start_time, slot.end_time, gender));
    return gender === "male" ? [...filtered].sort(maleOrder) : filtered;
  }, [slots, gender]);

  useEffect(() => {
    if (!eventId && events.length > 0) setEventId(events[0].id);
  }, [events, eventId]);

  useEffect(() => {
    if (event && !selectedDate && event.pahare_dates.length > 0) {
      setSelectedDate(event.pahare_dates[0]);
    }
  }, [event, selectedDate]);

  const selectedSlot: PahareSlot | undefined = slots.find((slot) => slot.id === slotId);

  const changePerson = (key: keyof PersonValues, value: string) => {
    setPerson((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined as never }));
  };

  const next = () => {
    setSubmitError(null);
    if (step === 0) {
      const found = validatePerson(person);
      if (Object.keys(found).length) {
        setErrors(found as never);
        return;
      }
    }
    if (step === 1 && !selectedDate) return;
    if (step === 2 && !slotId) return;
    setStep((value) => Math.min(4, value + 1));
  };

  const back = () => setStep((value) => Math.max(0, value - 1));

  const submit = async () => {
    if (!eventId || !slotId) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await api<BookingConfirmation>("/api/v1/public/pahare/bookings", {
        method: "POST",
        body: {
          event_id: eventId,
          slot_id: slotId,
          gender: gender || undefined,
          devotee: personPayload(person),
          family_members: Number(person.family_members) || 0,
          notes: person.notes.trim() || null,
        },
        auth: false,
      });
      setConfirmation(response);
      setStep(4);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const detail = err instanceof ApiError ? err.detail : "generic";
      setSubmitError(detail);
    } finally {
      setSubmitting(false);
    }
  };

  const restart = () => {
    setConfirmation(null);
    setPerson(emptyPerson);
    setSlotId(null);
    setGender("");
    setStep(0);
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
          <h1>{t("pahare.title")}</h1>
          <p>{t("pahare.subtitle")}</p>
        </div>
        <EmptyState
          icon="🌼"
          title={t("home.noEvents")}
          action={
            <LinkButton to="/" variant="secondary" className="mt-4">
              {t("form.goHome")}
            </LinkButton>
          }
        />
      </div>
    );
  }

  return (
    <div className="container page">
      <div className="page-hero">
        <h1>{t("pahare.title")}</h1>
        <p>{t("pahare.subtitle")}</p>
      </div>

      <Stepper steps={STEPS.map((key) => ({ key, label: t(key) }))} current={step} />

      {event ? (
        <div className="event-strip">
          <div className="row">
            <div className="event-strip__date">
              <strong>{date(event.start_date).split(" ")[0]}</strong>
              <span>{date(event.start_date).split(" ").slice(1).join(" ")}</span>
            </div>
            <div>
              <strong>{lang === "mr" ? event.name_mr : event.name_en}</strong>
              <div className="small muted">
                {date(event.start_date)} — {date(event.end_date)}
              </div>
            </div>
          </div>
          {events.length > 1 ? (
            <label className="field" style={{ minWidth: 220 }}>
              <span className="label">{t("common.event")}</span>
              <Select
                value={eventId ?? ""}
                onChange={(changeEvent) => {
                  setEventId(Number(changeEvent.target.value));
                  setSelectedDate("");
                  setSlotId(null);
                }}
              >
                {events.map((item) => (
                  <option key={item.id} value={item.id}>
                    {lang === "mr" ? item.name_mr : item.name_en}
                  </option>
                ))}
              </Select>
            </label>
          ) : null}
        </div>
      ) : null}

      <div className="card">
        {step === 0 ? (
          <div className="stack">
            <div className="card__header">
              <h2 className="card__title">{t("form.stepName")}</h2>
              <p className="card__hint">{t("form.privateNote")}</p>
            </div>
            <PersonFields
              values={person}
              errors={errors}
              onChange={changePerson}
              showFamily
            />
            <p className="small muted mb-0">
              जुनी नोंद असल्यास तीच नोंद पुन्हा वापरली जाईल — माहिती दोन वेळा भरावी लागणार नाही.
            </p>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="stack">
            <h2 className="card__title">{t("pahare.selectDate")}</h2>
            {dates.length === 0 ? (
              <Alert kind="warning">{t("pahare.noSlots")}</Alert>
            ) : (
              <div className="date-grid">
                {dates.map((day) => (
                  <button
                    key={day}
                    type="button"
                    className={`date-pill ${selectedDate === day ? "is-selected" : ""}`.trim()}
                    onClick={() => {
                      setSelectedDate(day);
                      setSlotId(null);
                    }}
                  >
                    <strong>{date(day).split(" ")[0]}</strong>
                    <small>{date(day).split(" ").slice(1).join(" ")}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {step === 2 ? (
          <div className="stack">
            <div className="row-between">
              <h2 className="card__title">{t("pahare.selectSlot")}</h2>
              <span className="badge badge--info">{date(selectedDate)}</span>
            </div>

            {!gender ? (
              <div className="stack">
                <p className="card__hint mb-0">{t("pahare.genderHint")}</p>
                <div className="gender-grid">
                  <button
                    type="button"
                    className="gender-card"
                    onClick={() => {
                      setGender("female");
                      setSlotId(null);
                    }}
                  >
                    <span className="gender-card__icon" aria-hidden="true">🌤️</span>
                    <strong>{t("pahare.female")}</strong>
                    <span className="small muted">{t("pahare.femaleWindow")}</span>
                  </button>
                  <button
                    type="button"
                    className="gender-card"
                    onClick={() => {
                      setGender("male");
                      setSlotId(null);
                    }}
                  >
                    <span className="gender-card__icon" aria-hidden="true">🌙</span>
                    <strong>{t("pahare.male")}</strong>
                    <span className="small muted">{t("pahare.maleWindow")}</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="gender-summary">
                  <span>
                    <span className="tiny muted">{t("pahare.gender")}</span>
                    <strong className="gender-summary__value">
                      {gender === "female" ? t("pahare.female") : t("pahare.male")}
                    </strong>
                    <span className="small muted">
                      {gender === "female" ? t("pahare.femaleWindow") : t("pahare.maleWindow")}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="gender-summary__change"
                    onClick={() => {
                      setGender("");
                      setSlotId(null);
                    }}
                  >
                    {t("pahare.changeGender")}
                  </button>
                </div>

                <div className="slot-legend">
                  <span>
                    <i className="legend-available" /> {t("pahare.available")}
                  </span>
                  <span>
                    <i className="legend-few" /> {t("pahare.few")}
                  </span>
                  <span>
                    <i className="legend-full" /> {t("pahare.full")}
                  </span>
                </div>
                {gender === "male" ? <p className="tiny muted mb-0">{t("pahare.overnightNote")}</p> : null}
                {slotsLoading ? <LoadingBlock /> : null}
                {!slotsLoading && genderSlots.length === 0 ? (
                  <Alert kind="warning">{t("pahare.noGenderSlots")}</Alert>
                ) : null}
                <div className="slot-grid">
                  {genderSlots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      className={`slot ${slot.status === "full" ? "slot--full" : ""} ${slot.status === "few" ? "slot--few" : ""} ${slotId === slot.id ? "is-selected" : ""}`.trim()}
                      onClick={() => setSlotId(slot.id)}
                      disabled={slot.status === "full"}
                      aria-pressed={slotId === slot.id}
                    >
                      <span className="slot__time">
                        {digits(time(slot.start_time))} – {digits(time(slot.end_time))}
                      </span>
                      <span className="slot__meta">
                        {slot.status === "full"
                          ? t("pahare.full")
                          : `${t("pahare.available")}: ${digits(String(slot.available))} / ${digits(String(slot.capacity))}`}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : null}

        {step === 3 ? (
          <div className="stack">
            <h2 className="card__title">{t("form.reviewTitle")}</h2>
            <p className="card__hint">{t("form.reviewNote")}</p>
            <div className="review-grid">
              <div className="card card--cream card--tight">
                <h3 className="card__title">{t("form.stepName")}</h3>
                <div className="detail-list" style={{ margin: 0 }}>
                  <div className="detail-list__row">
                    <span>{t("common.name")}</span>
                    <span>{person.full_name_mr}</span>
                  </div>
                  {person.full_name_en ? (
                    <div className="detail-list__row">
                      <span>English</span>
                      <span>{person.full_name_en}</span>
                    </div>
                  ) : null}
                  <div className="detail-list__row">
                    <span>{t("common.mobile")}</span>
                    <span>{digits(person.mobile)}</span>
                  </div>
                  <div className="detail-list__row">
                    <span>{t("common.village")}</span>
                    <span>{person.village}</span>
                  </div>
                  <div className="detail-list__row">
                    <span>{t("common.familyMembers")}</span>
                    <span>{digits(person.family_members || "0")}</span>
                  </div>
                </div>
              </div>
              <div className="card card--cream card--tight">
                <h3 className="card__title">{t("pahare.seva")}</h3>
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
                    <span>{t("pahare.gender")}</span>
                    <span>{gender === "female" ? t("pahare.female") : gender === "male" ? t("pahare.male") : "—"}</span>
                  </div>
                  <div className="detail-list__row">
                    <span>{t("common.time")}</span>
                    <span>
                      {selectedSlot
                        ? `${digits(time(selectedSlot.start_time))} – ${digits(time(selectedSlot.end_time))}`
                        : "—"}
                    </span>
                  </div>
                  {person.notes ? (
                    <div className="detail-list__row">
                      <span>{t("common.notes")}</span>
                      <span>{person.notes}</span>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            {submitError ? <Alert kind="error">{errorText(submitError)}</Alert> : null}
          </div>
        ) : null}

        {step === 4 && confirmation ? (
          <div className="confirm-card">
            <img
              className="confirm-logo"
              src="/assets/branding/swami-samarth-logo.webp"
              alt="श्री स्वामी समर्थ"
              width={236}
              height={419}
            />
            <div className="confirm-card__tick">✓</div>
            <h2 style={{ marginBottom: "0.3rem" }}>{t("form.confirmTitle")}</h2>
            <p className="muted">{lang === "mr" ? confirmation.message_mr : confirmation.message_en}</p>
            <ReferenceBox
              reference={confirmation.reference}
              mobile={confirmation.booking.devotee?.mobile ?? person.mobile}
            />
            <div className="detail-list">
              <div className="detail-list__row">
                <span>{t("common.event")}</span>
                <span>{lang === "mr" ? event?.name_mr : event?.name_en}</span>
              </div>
              <div className="detail-list__row">
                <span>{t("form.fullNameMr")}</span>
                <span>{confirmation.booking.devotee?.full_name_mr}</span>
              </div>
              <div className="detail-list__row">
                <span>{t("common.date")}</span>
                <span>{date(confirmation.booking.slot?.slot_date)}</span>
              </div>
              <div className="detail-list__row">
                <span>{t("common.time")}</span>
                <span>
                  {digits(time(confirmation.booking.slot?.start_time))} –{" "}
                  {digits(time(confirmation.booking.slot?.end_time))}
                </span>
              </div>
              <div className="detail-list__row">
                <span>{t("common.status")}</span>
                <span>{t("status.registered")}</span>
              </div>
            </div>
            <p className="small muted mt-4">{t("form.confirmNote")}</p>
            <div className="confirm-actions">
              <Button variant="secondary" onClick={restart}>
                {t("form.another")}
              </Button>
              <LinkButton to="/">
                {t("form.goHome")}
              </LinkButton>
            </div>
          </div>
        ) : null}

        {step < 4 ? (
          <div className="row-between mt-6">
            <Button variant="ghost" onClick={step === 0 ? undefined : back} disabled={step === 0}>
              ← {t("common.previous")}
            </Button>
            {step < 3 ? (
              <Button
                onClick={next}
                disabled={
                  (step === 0 && Object.keys(validatePerson(person)).length > 0 && false) ||
                  (step === 1 && !selectedDate) ||
                  (step === 2 && (!slotId || !gender))
                }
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

      <p className="small muted center mt-6">
        {t("pahare.subtitle")} · {t("form.privateNote")}
      </p>
    </div>
  );
}
