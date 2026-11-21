import { useCallback, useEffect, useMemo, useState } from "react";
import type { AartiCalendar, AartiDay, AartiRegistration, EventDetail, Paged } from "@shared/types";
import { ApiError, api } from "../../api";
import { useAuth } from "../../auth";
import { useI18n } from "../../i18n";
import { useRealtime } from "../../realtime";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Field,
  LoadingBlock,
  Modal,
  Pagination,
  Select,
  StatusBadge,
  TextInput,
} from "../../components/ui";
import { AartiCalendar as Calendar } from "../../components/AartiCalendar";
import { DevoteePicker, type DevoteeSelection } from "../../components/DevoteePicker";

export function AartiAdminPage() {
  const { t, lang, date, time, digits, errorText } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { revision } = useRealtime();

  const [events, setEvents] = useState<EventDetail[]>([]);
  const [eventId, setEventId] = useState<number | null>(null);
  const [eventDetail, setEventDetail] = useState<EventDetail | null>(null);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [calendar, setCalendar] = useState<AartiCalendar | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [day, setDay] = useState<AartiDay | null>(null);
  const [slots, setSlots] = useState<AartiDay["slots"]>([]);
  const [rows, setRows] = useState<Paged<AartiRegistration> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");

  const [showNew, setShowNew] = useState(false);
  const [selection, setSelection] = useState<DevoteeSelection | null>(null);
  const [newTimeId, setNewTimeId] = useState<number | null>(null);
  const [formSlots, setFormSlots] = useState<AartiDay["slots"]>([]);
  const [editSlots, setEditSlots] = useState<AartiDay["slots"]>([]);
  const [newFamily, setNewFamily] = useState("0");
  const [newNotes, setNewNotes] = useState("");
  const [newDate, setNewDate] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<AartiRegistration | null>(null);
  const [editTimeId, setEditTimeId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editFamily, setEditFamily] = useState("0");
  const [configBusy, setConfigBusy] = useState(false);
  const [capacityDraft, setCapacityDraft] = useState<Record<number, string>>({});

  const event = useMemo(() => events.find((item) => item.id === eventId) ?? null, [events, eventId]);

  useEffect(() => {
    api<EventDetail[]>("/api/v1/management/events")
      .then((data) => {
        setEvents(data);
        if (data.length) setEventId((current) => current ?? data[0].id);
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"));
  }, []);

  useEffect(() => {
    if (!event) return;
    if (selectedDate) return;
    setSelectedDate(event.start_date);
    const start = new Date(`${event.start_date}T00:00:00Z`);
    setYear(start.getUTCFullYear());
    setMonth(start.getUTCMonth() + 1);
  }, [event, selectedDate]);

  useEffect(() => {
    if (!eventId) return;
    let alive = true;
    api<EventDetail>(`/api/v1/management/events/${eventId}`)
      .then((data) => alive && setEventDetail(data))
      .catch(() => alive && setEventDetail(null));
    return () => {
      alive = false;
    };
  }, [eventId, revision]);

  useEffect(() => {
    if (!eventId) return;
    let alive = true;
    api<AartiCalendar>(`/api/v1/management/aarti/calendar?event_id=${eventId}&year=${year}&month=${month}`)
      .then((data) => alive && setCalendar(data))
      .catch(() => alive && setCalendar(null));
    return () => {
      alive = false;
    };
  }, [eventId, year, month, revision]);

  const loadDay = useCallback(() => {
    if (!eventId || !selectedDate) return;
    api<AartiDay>(`/api/v1/management/aarti/day?event_id=${eventId}&date=${selectedDate}`)
      .then((data) => {
        setDay(data);
        setSlots(data.slots);
        setNewTimeId(data.slots.find((slot) => slot.available > 0)?.aarti_time_id ?? null);
      })
      .catch(() => {
        setDay(null);
        setSlots([]);
      });
  }, [eventId, selectedDate]);

  const loadRows = useCallback(() => {
    if (!eventId) return;
    setLoading(true);
    const params = new URLSearchParams({
      event_id: String(eventId),
      page: String(page),
      page_size: "25",
      status: "registered",
    });
    if (selectedDate) params.set("date", selectedDate);
    if (rangeFrom) params.set("date_from", rangeFrom);
    if (rangeTo) params.set("date_to", rangeTo);
    if (search.trim()) params.set("q", search.trim());
    api<Paged<AartiRegistration>>(`/api/v1/management/aarti/registrations?${params.toString()}`)
      .then((data) => {
        setRows(data);
        setError(null);
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));
  }, [eventId, selectedDate, rangeFrom, rangeTo, search, page]);

  useEffect(() => {
    loadDay();
  }, [loadDay, revision]);

  useEffect(() => {
    loadRows();
  }, [loadRows, revision]);

  useEffect(() => {
    setNewDate(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    const handle = window.setTimeout(() => setSearch(query), 300);
    return () => window.clearTimeout(handle);
  }, [query]);

  const shiftDate = (delta: number) => {
    if (!selectedDate) return;
    const next = new Date(`${selectedDate}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + delta);
    setSelectedDate(next.toISOString().slice(0, 10));
    setYear(next.getUTCFullYear());
    setMonth(next.getUTCMonth() + 1);
    setPage(1);
  };

  const submitNew = async () => {
    const targetDate = newDate || selectedDate;
    if (!eventId || !newTimeId || !targetDate || !selection) {
      setFormError("devotee_required");
      return;
    }
    setSaving(true);
    setFormError(null);
    const body: Record<string, unknown> = {
      event_id: eventId,
      aarti_time_id: newTimeId,
      slot_date: targetDate,
      family_members: Number(newFamily) || 0,
      notes: newNotes || null,
    };
    if (selection.mode === "existing") body.devotee_id = selection.devotee.id;
    else
      body.devotee = {
        full_name_mr: selection.person.full_name_mr,
        full_name_en: selection.person.full_name_en || null,
        mobile: selection.person.mobile,
        village: selection.person.village,
        address: selection.person.address || null,
      };
    try {
      await api("/api/v1/management/aarti/registrations", { method: "POST", body });
      setShowNew(false);
      setSelection(null);
      setPage(1);
      loadDay();
      loadRows();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSaving(false);
    }
  };

  const markAttendance = async (row: AartiRegistration, attendance: "present" | "absent") => {
    try {
      await api(`/api/v1/management/aarti/registrations/${row.id}/attendance`, {
        method: "POST",
        body: { attendance },
      });
      loadDay();
      loadRows();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const cancel = async (row: AartiRegistration) => {
    try {
      await api(`/api/v1/management/aarti/registrations/${row.id}/cancel`, { method: "POST", body: {} });
      loadDay();
      loadRows();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const submitEdit = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await api(`/api/v1/management/aarti/registrations/${editing.id}`, {
        method: "PATCH",
        body: {
          aarti_time_id: editTimeId,
          slot_date: editDate || editing.slot_date,
          family_members: Number(editFamily) || 0,
        },
      });
      setEditing(null);
      loadDay();
      loadRows();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSaving(false);
    }
  };

  const saveCapacity = async (aartiId: number) => {
    const value = Number(capacityDraft[aartiId]);
    if (!value || value < 1) return;
    setConfigBusy(true);
    try {
      await api(`/api/v1/management/aarti/times/${aartiId}`, {
        method: "PATCH",
        body: { capacity: value },
      });
      const fresh = await api<EventDetail>(`/api/v1/management/events/${eventId}`);
      setEventDetail(fresh);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setConfigBusy(false);
    }
  };

  const toggleDay = async () => {
    if (!eventId || !selectedDate) return;
    setConfigBusy(true);
    try {
      if (day?.is_open === false) {
        await api(`/api/v1/management/aarti/days/${selectedDate}?event_id=${eventId}`, {
          method: "DELETE",
        });
      } else {
        await api(`/api/v1/management/aarti/days/${selectedDate}?event_id=${eventId}`, {
          method: "PUT",
          body: { is_open: false },
        });
      }
      loadDay();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setConfigBusy(false);
    }
  };

  const displayDate = selectedDate
    ? new Intl.DateTimeFormat(lang === "mr" ? "mr-IN" : "en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${selectedDate}T00:00:00Z`))
    : "";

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
    <div className="stack">
      {error ? <Alert kind="error" onRetry={loadRows}>{errorText(error)}</Alert> : null}

      <div className="filter-bar no-print">
        <Field label={t("common.event")} htmlFor="a-event">
          <Select
            id="a-event"
            value={eventId ?? ""}
            onChange={(changeEvent) => {
              setEventId(Number(changeEvent.target.value));
              setSelectedDate("");
              setPage(1);
            }}
          >
            {events.map((item) => (
              <option key={item.id} value={item.id}>
                {lang === "mr" ? item.name_mr : item.name_en}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("aarti.from")} htmlFor="a-from">
          <TextInput id="a-from" type="date" value={rangeFrom} onChange={(event) => { setRangeFrom(event.target.value); setPage(1); }} />
        </Field>
        <Field label={t("aarti.to")} htmlFor="a-to">
          <TextInput id="a-to" type="date" value={rangeTo} onChange={(event) => { setRangeTo(event.target.value); setPage(1); }} />
        </Field>
        <div className="field" style={{ flex: 1, minWidth: 180 }}>
          <span className="label">{t("common.search")}</span>
          <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("common.searchPlaceholder")} />
        </div>
      </div>

      <div className="mgmt-aarti-split no-print">
        <Calendar
          year={year}
          month={month}
          days={calendar?.days ?? []}
          selected={selectedDate}
          onSelect={(value) => {
            setSelectedDate(value);
            setPage(1);
            setRangeFrom("");
            setRangeTo("");
          }}
          onMonth={(nextYear, nextMonth) => {
            setYear(nextYear);
            setMonth(nextMonth);
          }}
        />

        <Card title={t("aarti.schedule")}>
          <div className="aarti-day-head">
            <h2 style={{ fontSize: "var(--text-base)" }}>{displayDate}</h2>
            {day ? (
              <span className={`badge badge--${day.status === "closed" ? "neutral" : day.status === "full" ? "danger" : day.status === "partial" ? "warning" : "success"}`}>
                {statusLabel(day.status)}
              </span>
            ) : null}
          </div>

          {day && !day.is_open ? <Alert kind="info">{t("aarti.closedDay")}</Alert> : null}

          {day?.is_open ? (
            <>
              <div className="aarti-slot-list">
                {slots.map((slot) => (
                  <div key={slot.aarti_time_id} className={`aarti-slot ${slot.available === 0 ? "aarti-slot--full" : ""}`.trim()}>
                    <span className="aarti-slot__time">{digits(time(slot.aarti_time))}</span>
                    <span className="aarti-slot__body">
                      <span className="aarti-slot__label">{lang === "mr" ? slot.label_mr : slot.label_en}</span>
                      <span className="aarti-slot__names">
                        {slot.devotee_names.length ? slot.devotee_names.join(", ") : t("aarti.available")}
                      </span>
                    </span>
                    <span className="aarti-slot__side">
                      <span className={`badge badge--${slot.status === "full" ? "danger" : slot.status === "partial" ? "warning" : "success"}`}>
                        {digits(String(slot.booked_count))}/{digits(String(slot.capacity))}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
              <p className="tiny muted mt-4 mb-0">
                {t("aarti.dayTotals", { booked: digits(String(day.booked)), capacity: digits(String(day.capacity)) })}
              </p>
            </>
          ) : null}

          <div className="row mt-4 no-print">
            <Button size="sm" variant="secondary" onClick={() => setShowNew(true)} disabled={!day?.is_open || slots.length === 0}>
              + {t("aarti.addBooking")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => window.print()}>
              {t("aarti.printDay")}
            </Button>
            {isAdmin ? (
              <Button size="sm" variant="ghost" onClick={() => void toggleDay()} disabled={configBusy}>
                {day?.is_open === false ? t("aarti.openDay") : t("aarti.closeDay")}
              </Button>
            ) : null}
          </div>
        </Card>
      </div>

      {isAdmin && eventDetail ? (
        <Card title={t("aarti.configTitle")} className="no-print">
          <div className="aarti-config-grid">
            {(eventDetail.aarti_times ?? []).map((aarti) => (
              <div key={aarti.id} className="aarti-config-row">
                <span className="aarti-config-row__time">{digits(time(aarti.aarti_time))}</span>
                <span className="small muted" style={{ flex: 1, minWidth: 120 }}>
                  {lang === "mr" ? aarti.label_mr : aarti.label_en}
                </span>
                <Field label={t("aarti.capacity")} htmlFor={`cap-${aarti.id}`}>
                  <TextInput
                    id={`cap-${aarti.id}`}
                    type="number"
                    min={1}
                    value={capacityDraft[aarti.id] ?? String(aarti.capacity)}
                    onChange={(changeEvent) =>
                      setCapacityDraft({ ...capacityDraft, [aarti.id]: changeEvent.target.value })
                    }
                  />
                </Field>
                <Button size="sm" variant="secondary" onClick={() => void saveCapacity(aarti.id)} disabled={configBusy}>
                  {t("common.save")}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {rows && rows.items.length > 0 ? (
        <Card className="no-print">
          <div className="table-wrap">
            <table className="table table--cards">
              <thead>
                <tr>
                  <th>{t("common.reference")}</th>
                  <th>{t("common.name")}</th>
                  <th>{t("common.date")}</th>
                  <th>{t("aarti.selectTime")}</th>
                  <th>{t("common.familyMembers")}</th>
                  <th>{t("common.attendance")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.items.map((row) => (
                  <tr key={row.id}>
                    <td data-label={t("common.reference")} style={{ fontFamily: "var(--font-mono)" }}>{row.reference}</td>
                    <td data-label={t("common.name")}>
                      <strong>{row.devotee?.full_name_mr}</strong>
                      <div className="tiny muted">
                        {digits(row.devotee?.mobile ?? "")} · {row.devotee?.village}
                      </div>
                    </td>
                    <td data-label={t("common.date")} className="nowrap">{date(row.slot_date)}</td>
                    <td data-label={t("aarti.selectTime")} className="nowrap">
                      {digits(time(row.aarti_time?.aarti_time))}
                    </td>
                    <td data-label={t("common.familyMembers")}>{digits(String(row.family_members))}</td>
                    <td data-label={t("common.attendance")}>
                      <StatusBadge status={row.attendance} />
                    </td>
                    <td className="cell-actions">
                      <div className="cell-actions">
                        <Button variant="ghost" size="sm" onClick={() => markAttendance(row, "present")}>✓</Button>
                        <Button variant="ghost" size="sm" onClick={() => markAttendance(row, "absent")}>✗</Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setEditing(row);
                            setEditTimeId(row.aarti_time_id);
                            setEditDate(row.slot_date);
                            setEditFamily(String(row.family_members));
                            api<AartiDay>(`/api/v1/management/aarti/day?event_id=${eventId}&date=${row.slot_date}`)
                              .then((data) => setEditSlots(data.slots))
                              .catch(() => setEditSlots([]));
                          }}
                        >
                          {t("common.edit")}
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => cancel(row)}>
                          {t("common.cancel")}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={25} total={rows.total} onPage={setPage} />
        </Card>
      ) : null}

      {rows && rows.items.length === 0 && !loading ? (
        <EmptyState icon="🪔" title={t("pahareMgmt.noBookings")} />
      ) : null}

      <div className="print-area">
        <div className="print-title">{t("aarti.schedule")}</div>
        <div className="print-subtitle">{displayDate}</div>
        <table className="print-table">
          <thead>
            <tr>
              <th>{t("common.time")}</th>
              <th>{t("aarti.bookedBy")}</th>
              <th>{t("common.status")}</th>
            </tr>
          </thead>
          <tbody>
            {slots.map((slot) => (
              <tr key={slot.aarti_time_id}>
                <td>{time(slot.aarti_time)}</td>
                <td>{slot.devotee_names.length ? slot.devotee_names.join(", ") : t("aarti.available")}</td>
                <td>{statusLabel(slot.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {day && !day.is_open ? <p>{t("aarti.closedDay")}</p> : null}
      </div>

      <Modal
        open={showNew}
        title={t("aarti.addBooking")}
        onClose={() => setShowNew(false)}
        wide
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowNew(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={submitNew} disabled={saving}>
              {saving ? t("common.saving") : t("common.save")}
            </Button>
          </>
        }
      >
        <div className="stack">
          <div className="form-grid">
            <Field label={t("common.date")} htmlFor="new-aarti-date" required>
              <TextInput
                id="new-aarti-date"
                type="date"
                value={newDate}
                min={event?.start_date}
                max={event?.end_date}
                onChange={(changeEvent) => {
                  setNewDate(changeEvent.target.value);
                  api<AartiDay>(`/api/v1/management/aarti/day?event_id=${eventId}&date=${changeEvent.target.value}`)
                    .then((data) => {
                      setFormSlots(data.slots);
                      setNewTimeId(data.slots.find((slot) => slot.available > 0)?.aarti_time_id ?? null);
                    })
                    .catch(() => setFormSlots([]));
                }}
              />
            </Field>
            <Field label={t("aarti.selectTime")} htmlFor="new-aarti-time" required>
              <Select
                id="new-aarti-time"
                value={newTimeId ?? ""}
                onChange={(changeEvent) => setNewTimeId(Number(changeEvent.target.value))}
              >
                {formSlots.map((slot) => (
                  <option key={slot.aarti_time_id} value={slot.aarti_time_id} disabled={slot.available === 0}>
                    {time(slot.aarti_time)} · {slot.label_mr} {slot.available === 0 ? `(${t("pahare.full")})` : ""}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <DevoteePicker value={selection} onChange={setSelection} />
          <div className="form-grid">
            <Field label={t("common.familyMembers")} htmlFor="new-aarti-family">
              <TextInput id="new-aarti-family" type="number" min={0} value={newFamily} onChange={(changeEvent) => setNewFamily(changeEvent.target.value)} />
            </Field>
            <Field label={t("common.notes")} htmlFor="new-aarti-notes">
              <TextInput id="new-aarti-notes" value={newNotes} onChange={(changeEvent) => setNewNotes(changeEvent.target.value)} lang="mr" />
            </Field>
          </div>
          {formError ? <Alert kind="error">{errorText(formError)}</Alert> : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(editing)}
        title={t("common.edit")}
        onClose={() => setEditing(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={submitEdit} disabled={saving}>
              {t("common.save")}
            </Button>
          </>
        }
      >
        <div className="stack">
          <p className="small muted mb-0">{editing?.devotee?.full_name_mr}</p>
          <Field label={t("common.date")} htmlFor="edit-aarti-date">
            <TextInput
              id="edit-aarti-date"
              type="date"
              value={editDate}
              min={editing?.slot_date}
              onChange={(changeEvent) => {
                const value = changeEvent.target.value;
                setEditDate(value);
                api<AartiDay>(`/api/v1/management/aarti/day?event_id=${eventId}&date=${value}`)
                  .then((data) => setEditSlots(data.slots))
                  .catch(() => setEditSlots([]));
              }}
            />
          </Field>
          <Field label={t("aarti.selectTime")} htmlFor="edit-aarti-time">
            <Select id="edit-aarti-time" value={editTimeId ?? ""} onChange={(changeEvent) => setEditTimeId(Number(changeEvent.target.value))}>
              {(editSlots.length ? editSlots : eventDetail?.aarti_times ?? []).map((slot) => (
                <option key={"aarti_time_id" in slot ? slot.aarti_time_id : slot.id} value={"aarti_time_id" in slot ? slot.aarti_time_id : slot.id}>
                  {time(slot.aarti_time)} · {slot.label_mr}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("common.familyMembers")} htmlFor="edit-aarti-family">
            <TextInput id="edit-aarti-family" type="number" min={0} value={editFamily} onChange={(changeEvent) => setEditFamily(changeEvent.target.value)} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
