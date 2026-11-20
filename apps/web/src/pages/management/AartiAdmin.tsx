import { useCallback, useEffect, useMemo, useState } from "react";
import type { AartiRegistration, AartiSlot, EventDetail, Paged } from "@shared/types";
import { ApiError, api } from "../../api";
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
import { DevoteePicker, type DevoteeSelection } from "../../components/DevoteePicker";

function dateRange(start: string, end: string): string[] {
  const out: string[] = [];
  const cursor = new Date(`${start}T00:00:00`);
  const last = new Date(`${end}T00:00:00`);
  while (cursor <= last && out.length < 90) {
    out.push(cursor.toISOString().slice(0, 10));
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

export function AartiAdminPage() {
  const { t, lang, date, time, digits, errorText } = useI18n();
  const { revision } = useRealtime();
  const [events, setEvents] = useState<EventDetail[]>([]);
  const [eventId, setEventId] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [slots, setSlots] = useState<AartiSlot[]>([]);
  const [rows, setRows] = useState<Paged<AartiRegistration> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const [showNew, setShowNew] = useState(false);
  const [selection, setSelection] = useState<DevoteeSelection | null>(null);
  const [newTimeId, setNewTimeId] = useState<number | null>(null);
  const [newFamily, setNewFamily] = useState("0");
  const [newNotes, setNewNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<AartiRegistration | null>(null);
  const [editTimeId, setEditTimeId] = useState<number | null>(null);
  const [editFamily, setEditFamily] = useState("0");

  const event = useMemo(() => events.find((item) => item.id === eventId) ?? null, [events, eventId]);
  const dates = useMemo(() => (event ? dateRange(event.start_date, event.end_date) : []), [event]);

  useEffect(() => {
    api<EventDetail[]>("/api/v1/management/events")
      .then((data) => {
        setEvents(data);
        if (data.length) setEventId((current) => current ?? data[0].id);
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"));
  }, []);

  useEffect(() => {
    if (event && !selectedDate) setSelectedDate(event.start_date);
  }, [event, selectedDate]);

  const load = useCallback(() => {
    if (!eventId) return;
    setLoading(true);
    const query = new URLSearchParams({ event_id: String(eventId), page: String(page), page_size: "25", status: "registered" });
    if (selectedDate) query.set("date", selectedDate);
    api<Paged<AartiRegistration>>(`/api/v1/management/aarti/registrations?${query.toString()}`)
      .then((data) => {
        setRows(data);
        setError(null);
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));

    if (selectedDate) {
      api<AartiSlot[]>(`/api/v1/management/aarti/slots?event_id=${eventId}&date=${selectedDate}`)
        .then((data) => {
          setSlots(data);
          setNewTimeId(data.find((slot) => !slot.booked)?.aarti_time_id ?? null);
        })
        .catch(() => setSlots([]));
    }
  }, [eventId, selectedDate, page]);

  useEffect(() => {
    load();
  }, [load, revision]);

  const submitNew = async () => {
    if (!eventId || !newTimeId || !selectedDate || !selection) {
      setFormError("devotee_required");
      return;
    }
    setSaving(true);
    setFormError(null);
    const body: Record<string, unknown> = {
      event_id: eventId,
      aarti_time_id: newTimeId,
      slot_date: selectedDate,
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
      setPage(1);
      load();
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
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const cancel = async (row: AartiRegistration) => {
    try {
      await api(`/api/v1/management/aarti/registrations/${row.id}/cancel`, { method: "POST", body: {} });
      load();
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
        body: { aarti_time_id: editTimeId, family_members: Number(editFamily) || 0 },
      });
      setEditing(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack">
      <div className="row-between">
        <h2 style={{ margin: 0 }}>{t("management.aarti")}</h2>
        <Button onClick={() => setShowNew(true)} disabled={slots.length === 0}>
          + {t("aarti.title")}
        </Button>
      </div>

      {error ? <Alert kind="error" onRetry={load}>{errorText(error)}</Alert> : null}

      <div className="filter-bar">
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
        <Field label={t("common.date")} htmlFor="a-date">
          <Select id="a-date" value={selectedDate} onChange={(changeEvent) => setSelectedDate(changeEvent.target.value)}>
            {dates.map((day) => (
              <option key={day} value={day}>
                {date(day)}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Card title={t("aarti.selectTime")}>
        {slots.length === 0 ? (
          <p className="muted small mb-0">{t("aarti.noSlots")}</p>
        ) : (
          <div className="grid grid-3">
            {slots.map((slot) => (
              <div key={slot.aarti_time_id} className={`slot ${slot.booked ? "slot--full" : ""}`.trim()}>
                <span className="slot__time">{digits(time(slot.aarti_time))}</span>
                <span className="slot__meta">{lang === "mr" ? slot.label_mr : slot.label_en}</span>
                <span className={`badge badge--${slot.booked ? "danger" : "success"}`}>
                  {slot.booked ? t("pahare.full") : t("pahare.available")}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {loading && !rows ? <LoadingBlock /> : null}
      {rows && rows.items.length === 0 ? <EmptyState icon="🪔" title={t("pahareMgmt.noBookings")} /> : null}
      {rows && rows.items.length > 0 ? (
        <Card>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("common.reference")}</th>
                  <th>{t("common.name")}</th>
                  <th>{t("aarti.selectTime")}</th>
                  <th>{t("common.familyMembers")}</th>
                  <th>{t("common.attendance")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.items.map((row) => (
                  <tr key={row.id}>
                    <td style={{ fontFamily: "var(--font-mono)" }}>{row.reference}</td>
                    <td>
                      <strong>{row.devotee?.full_name_mr}</strong>
                      <div className="tiny muted">
                        {digits(row.devotee?.mobile ?? "")} · {row.devotee?.village}
                      </div>
                    </td>
                    <td className="nowrap">
                      {digits(time(row.aarti_time?.aarti_time))}
                      <div className="tiny muted">{lang === "mr" ? row.aarti_time?.label_mr : row.aarti_time?.label_en}</div>
                    </td>
                    <td>{digits(String(row.family_members))}</td>
                    <td>
                      <StatusBadge status={row.attendance} />
                    </td>
                    <td>
                      <div className="cell-actions">
                        <Button variant="ghost" size="sm" onClick={() => markAttendance(row, "present")}>
                          ✓
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => markAttendance(row, "absent")}>
                          ✗
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setEditing(row);
                            setEditTimeId(row.aarti_time_id);
                            setEditFamily(String(row.family_members));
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

      <Modal
        open={showNew}
        title={t("aarti.title")}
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
          <Field label={t("aarti.selectTime")} htmlFor="new-aarti-time" required>
            <Select id="new-aarti-time" value={newTimeId ?? ""} onChange={(changeEvent) => setNewTimeId(Number(changeEvent.target.value))}>
              {slots.map((slot) => (
                <option key={slot.aarti_time_id} value={slot.aarti_time_id} disabled={slot.booked}>
                  {time(slot.aarti_time)} · {slot.label_mr} {slot.booked ? `(${t("pahare.full")})` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <DevoteePicker value={selection} onChange={setSelection} />
          <div className="form-grid">
            <Field label={t("common.familyMembers")} htmlFor="new-aarti-family">
              <TextInput id="new-aarti-family" type="number" min={0} value={newFamily} onChange={(changeEvent) => setNewFamily(changeEvent.target.value)} />
            </Field>
            <Field label={t("common.notes")} htmlFor="new-aarti-notes">
              <TextInput id="new-aarti-notes" value={newNotes} onChange={(changeEvent) => setNewNotes(changeEvent.target.value)} lang="mr" />
            </Field>
          </div>
          <p className="tiny muted mb-0">{date(selectedDate)}</p>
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
            <Button onClick={submitEdit}>{t("common.save")}</Button>
          </>
        }
      >
        <div className="stack">
          <p className="small muted mb-0">{editing?.devotee?.full_name_mr}</p>
          <Field label={t("aarti.selectTime")} htmlFor="edit-aarti-time">
            <Select id="edit-aarti-time" value={editTimeId ?? ""} onChange={(changeEvent) => setEditTimeId(Number(changeEvent.target.value))}>
              {slots.map((slot) => (
                <option key={slot.aarti_time_id} value={slot.aarti_time_id}>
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
