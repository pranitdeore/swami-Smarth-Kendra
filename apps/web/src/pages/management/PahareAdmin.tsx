import { useCallback, useEffect, useMemo, useState } from "react";
import type { EventDetail, Paged, PahareBooking, PahareSlot } from "@shared/types";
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
import { useDebounced } from "../../lib/hooks";

type SlotResponse = {
  event_id: number;
  dates: string[];
  slots: PahareSlot[];
  summary: { total_slots: number; capacity: number; booked: number; available: number; full_slots: number };
};

export function PahareAdminPage() {
  const { t, lang, date, time, digits, errorText } = useI18n();
  const { revision } = useRealtime();
  const [events, setEvents] = useState<EventDetail[]>([]);
  const [eventId, setEventId] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [tab, setTab] = useState<"bookings" | "slots">("bookings");
  const [data, setData] = useState<SlotResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("registered");
  const [attendanceFilter, setAttendanceFilter] = useState("");
  const [page, setPage] = useState(1);
  const [bookings, setBookings] = useState<Paged<PahareBooking> | null>(null);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const debouncedQuery = useDebounced(query);

  const [showNew, setShowNew] = useState(false);
  const [selection, setSelection] = useState<DevoteeSelection | null>(null);
  const [newSlotId, setNewSlotId] = useState<number | null>(null);
  const [newFamily, setNewFamily] = useState("0");
  const [newNotes, setNewNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [editBooking, setEditBooking] = useState<PahareBooking | null>(null);
  const [editSlotId, setEditSlotId] = useState<number | null>(null);
  const [editFamily, setEditFamily] = useState("0");
  const [editNotes, setEditNotes] = useState("");

  const [slotEditor, setSlotEditor] = useState<PahareSlot | null>(null);
  const [slotCapacity, setSlotCapacity] = useState("1");
  const [slotActive, setSlotActive] = useState(true);

  const event = useMemo(() => events.find((item) => item.id === eventId) ?? null, [events, eventId]);

  useEffect(() => {
    api<EventDetail[]>("/api/v1/management/events")
      .then((rows) => {
        setEvents(rows);
        if (rows.length > 0) setEventId((current) => current ?? rows[0].id);
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"));
  }, []);

  const loadSlots = useCallback(() => {
    if (!eventId) return;
    setLoading(true);
    const params = new URLSearchParams({ event_id: String(eventId) });
    if (selectedDate) params.set("date", selectedDate);
    api<SlotResponse>(`/api/v1/management/pahare/slots?${params.toString()}`)
      .then((response) => {
        setData(response);
        setError(null);
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));
  }, [eventId, selectedDate]);

  useEffect(() => {
    loadSlots();
  }, [loadSlots, revision]);

  useEffect(() => {
    if (!eventId) return;
    setBookingsLoading(true);
    const params = new URLSearchParams({
      event_id: String(eventId),
      page: String(page),
      page_size: "25",
    });
    if (selectedDate) params.set("date", selectedDate);
    if (statusFilter) params.set("status", statusFilter);
    if (attendanceFilter) params.set("attendance", attendanceFilter);
    if (debouncedQuery.trim()) params.set("q", debouncedQuery.trim());
    api<Paged<PahareBooking>>(`/api/v1/management/pahare/bookings?${params.toString()}`)
      .then(setBookings)
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setBookingsLoading(false));
  }, [eventId, selectedDate, statusFilter, attendanceFilter, debouncedQuery, page, revision]);

  const slots = data?.slots ?? [];
  const dates = data?.dates ?? [];

  const openNew = () => {
    setSelection(null);
    setNewSlotId(slots.find((slot) => slot.status !== "full")?.id ?? null);
    setNewFamily("0");
    setNewNotes("");
    setFormError(null);
    setShowNew(true);
  };

  const submitNew = async () => {
    if (!eventId || !newSlotId || !selection) {
      setFormError("devotee_required");
      return;
    }
    setSaving(true);
    setFormError(null);
    const body: Record<string, unknown> = {
      event_id: eventId,
      slot_id: newSlotId,
      family_members: Number(newFamily) || 0,
      notes: newNotes.trim() || null,
    };
    if (selection.mode === "existing") body.devotee_id = selection.devotee.id;
    else body.devotee = {
      full_name_mr: selection.person.full_name_mr,
      full_name_en: selection.person.full_name_en || null,
      mobile: selection.person.mobile,
      village: selection.person.village,
      address: selection.person.address || null,
    };
    try {
      await api("/api/v1/management/pahare/bookings", { method: "POST", body });
      setShowNew(false);
      loadSlots();
      setPage(1);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (booking: PahareBooking) => {
    setEditBooking(booking);
    setEditSlotId(booking.slot_id);
    setEditFamily(String(booking.family_members));
    setEditNotes(booking.notes ?? "");
    setFormError(null);
  };

  const submitEdit = async () => {
    if (!editBooking) return;
    setSaving(true);
    setFormError(null);
    try {
      await api(`/api/v1/management/pahare/bookings/${editBooking.id}`, {
        method: "PATCH",
        body: { slot_id: editSlotId, family_members: Number(editFamily) || 0, notes: editNotes.trim() || null },
      });
      setEditBooking(null);
      loadSlots();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSaving(false);
    }
  };

  const markAttendance = async (booking: PahareBooking, attendance: "present" | "absent") => {
    try {
      await api(`/api/v1/management/pahare/bookings/${booking.id}/attendance`, {
        method: "POST",
        body: { attendance },
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const cancelBooking = async (booking: PahareBooking) => {
    try {
      await api(`/api/v1/management/pahare/bookings/${booking.id}/cancel`, {
        method: "POST",
        body: { reason: "व्यवस्थापनामार्फत रद्द" },
      });
      loadSlots();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const openSlotEditor = (slot: PahareSlot) => {
    setSlotEditor(slot);
    setSlotCapacity(String(slot.capacity));
    setSlotActive(slot.is_active);
  };

  const saveSlot = async () => {
    if (!slotEditor) return;
    try {
      await api(`/api/v1/management/pahare/slots/${slotEditor.id}`, {
        method: "PATCH",
        body: { capacity: Number(slotCapacity), is_active: slotActive },
      });
      setSlotEditor(null);
      loadSlots();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  return (
    <div className="stack">
      <div className="row-between">
        <h2 style={{ margin: 0 }}>{t("management.pahare")}</h2>
        <Button onClick={openNew} disabled={slots.length === 0}>
          + {t("pahareMgmt.addBooking")}
        </Button>
      </div>

      {error ? <Alert kind="error" onRetry={loadSlots}>{errorText(error)}</Alert> : null}

      <div className="filter-bar">
        <Field label={t("common.event")} htmlFor="p-event">
          <Select
            id="p-event"
            value={eventId ?? ""}
            onChange={(event) => {
              setEventId(Number(event.target.value));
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
        <Field label={t("common.date")} htmlFor="p-date">
          <Select id="p-date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)}>
            <option value="">{t("common.all")}</option>
            {dates.map((day) => (
              <option key={day} value={day}>
                {date(day)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="field" style={{ flex: 1, minWidth: 200 }}>
          <span className="label">{t("common.search")}</span>
          <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("common.searchPlaceholder")} />
        </div>
        <Field label={t("common.status")} htmlFor="p-status">
          <Select id="p-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="">{t("common.all")}</option>
            <option value="registered">{t("status.registered")}</option>
            <option value="cancelled">{t("status.cancelled")}</option>
          </Select>
        </Field>
        <Field label={t("common.attendance")} htmlFor="p-attendance">
          <Select id="p-attendance" value={attendanceFilter} onChange={(event) => setAttendanceFilter(event.target.value)}>
            <option value="">{t("common.all")}</option>
            <option value="pending">{t("status.pending")}</option>
            <option value="present">{t("status.present")}</option>
            <option value="absent">{t("status.absent")}</option>
            <option value="changed">{t("status.changed")}</option>
          </Select>
        </Field>
      </div>

      {data ? (
        <div className="grid grid-4">
          <div className="stat-card">
            <span className="stat-card__label">{t("pahareMgmt.summary")}</span>
            <span className="stat-card__value">{digits(String(data.summary.total_slots))}</span>
            <span className="tiny muted">{t("pahareMgmt.slots")}</span>
          </div>
          <div className="stat-card">
            <span className="stat-card__label">{t("pahare.capacity")}</span>
            <span className="stat-card__value">{digits(String(data.summary.capacity))}</span>
          </div>
          <div className="stat-card">
            <span className="stat-card__label">{t("pahare.booked")}</span>
            <span className="stat-card__value">{digits(String(data.summary.booked))}</span>
          </div>
          <div className="stat-card">
            <span className="stat-card__label">{t("pahare.available")}</span>
            <span className="stat-card__value">{digits(String(data.summary.available))}</span>
          </div>
        </div>
      ) : null}

      <div className="tabs">
        <button type="button" className={`tab ${tab === "bookings" ? "is-active" : ""}`.trim()} onClick={() => setTab("bookings")}>
          {t("pahareMgmt.bookings")} {bookings ? `(${digits(String(bookings.total))})` : ""}
        </button>
        <button type="button" className={`tab ${tab === "slots" ? "is-active" : ""}`.trim()} onClick={() => setTab("slots")}>
          {t("pahareMgmt.slots")} {data ? `(${digits(String(data.slots.length))})` : ""}
        </button>
      </div>

      {tab === "slots" ? (
        <Card>
          {loading ? <LoadingBlock /> : null}
          {!loading && slots.length === 0 ? (
            <EmptyState icon="🕉️" title={t("pahare.noSlots")} text={t("eventsMgmt.slotConfig")} />
          ) : (
            <div className="slot-admin-grid">
              {slots.map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  className={`slot ${slot.status === "full" ? "slot--full" : ""} ${slot.status === "few" ? "slot--few" : ""}`.trim()}
                  onClick={() => openSlotEditor(slot)}
                >
                  <span className="slot__time">
                    {digits(time(slot.start_time))} – {digits(time(slot.end_time))}
                  </span>
                  <span className="slot__meta">
                    {date(slot.slot_date)} · {digits(String(slot.booked))}/{digits(String(slot.capacity))}
                  </span>
                  <span className={`badge badge--${slot.status === "full" ? "danger" : slot.status === "few" ? "warning" : "success"}`}>
                    {slot.status === "full" ? t("pahare.full") : slot.status === "few" ? t("pahare.few") : t("pahare.available")}
                  </span>
                  {!slot.is_active ? <span className="badge badge--neutral">off</span> : null}
                </button>
              ))}
            </div>
          )}
        </Card>
      ) : (
        <Card>
          {bookingsLoading && !bookings ? <LoadingBlock /> : null}
          {bookings && bookings.items.length === 0 ? (
            <EmptyState icon="📋" title={t("pahareMgmt.noBookings")} />
          ) : null}
          {bookings && bookings.items.length > 0 ? (
            <div className="table-wrap">
              <table className="table table--cards">
                <thead>
                  <tr>
                    <th>{t("common.reference")}</th>
                    <th>{t("common.name")}</th>
                    <th>{t("common.date")} / {t("common.time")}</th>
                    <th>{t("common.familyMembers")}</th>
                    <th>{t("common.status")}</th>
                    <th>{t("common.attendance")}</th>
                    <th>{t("common.actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.items.map((booking) => (
                    <tr key={booking.id}>
                      <td data-label={t("common.reference")} className="nowrap" style={{ fontFamily: "var(--font-mono)" }}>
                        {booking.reference}
                      </td>
                      <td data-label={t("common.name")}>
                        <strong>{booking.devotee?.full_name_mr}</strong>
                        <div className="tiny muted">
                          {digits(booking.devotee?.mobile ?? "")} · {booking.devotee?.village}
                        </div>
                      </td>
                      <td data-label={`${t("common.date")} / ${t("common.time")}`} className="nowrap">
                        {date(booking.slot?.slot_date)}
                        <div className="tiny muted">
                          {digits(time(booking.slot?.start_time))} – {digits(time(booking.slot?.end_time))}
                        </div>
                      </td>
                      <td data-label={t("common.familyMembers")}>{digits(String(booking.family_members))}</td>
                      <td data-label={t("common.status")}>
                        <StatusBadge status={booking.status} />
                      </td>
                      <td data-label={t("common.attendance")}>
                        <StatusBadge status={booking.attendance} />
                      </td>
                      <td className="cell-actions">
                        <div className="cell-actions">
                          {booking.status === "registered" ? (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => markAttendance(booking, "present")}>
                                ✓ {t("pahareMgmt.markPresent")}
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => markAttendance(booking, "absent")}>
                                ✗ {t("pahareMgmt.markAbsent")}
                              </Button>
                              <Button variant="secondary" size="sm" onClick={() => openEdit(booking)}>
                                {t("common.edit")}
                              </Button>
                              <Button variant="danger" size="sm" onClick={() => cancelBooking(booking)}>
                                {t("common.cancel")}
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {bookings ? (
            <Pagination page={page} pageSize={25} total={bookings.total} onPage={setPage} />
          ) : null}
        </Card>
      )}

      <Modal
        open={showNew}
        title={t("pahareMgmt.addBooking")}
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
          <Field label={t("pahareMgmt.selectSlot")} htmlFor="new-slot" required>
            <Select
              id="new-slot"
              value={newSlotId ?? ""}
              onChange={(event) => setNewSlotId(Number(event.target.value))}
            >
              <option value="">—</option>
              {slots.map((slot) => (
                <option key={slot.id} value={slot.id} disabled={slot.status === "full"}>
                  {date(slot.slot_date)} · {time(slot.start_time)}–{time(slot.end_time)} ({slot.available}/{slot.capacity})
                </option>
              ))}
            </Select>
          </Field>
          <DevoteePicker value={selection} onChange={setSelection} showFamily />
          <div className="form-grid">
            <Field label={t("common.familyMembers")} htmlFor="new-family">
              <TextInput id="new-family" type="number" min={0} value={newFamily} onChange={(event) => setNewFamily(event.target.value)} />
            </Field>
            <Field label={t("common.notes")} htmlFor="new-notes">
              <TextInput id="new-notes" value={newNotes} onChange={(event) => setNewNotes(event.target.value)} lang="mr" />
            </Field>
          </div>
          {formError ? <Alert kind="error">{errorText(formError)}</Alert> : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(editBooking)}
        title={t("pahareMgmt.editBooking")}
        onClose={() => setEditBooking(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditBooking(null)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={submitEdit} disabled={saving}>
              {saving ? t("common.saving") : t("common.save")}
            </Button>
          </>
        }
      >
        <div className="stack">
          <p className="small muted mb-0">
            {editBooking?.devotee?.full_name_mr} · {editBooking?.reference}
          </p>
          <Field label={t("pahareMgmt.selectSlot")} htmlFor="edit-slot">
            <Select id="edit-slot" value={editSlotId ?? ""} onChange={(event) => setEditSlotId(Number(event.target.value))}>
              {slots.map((slot) => (
                <option key={slot.id} value={slot.id} disabled={slot.id !== editBooking?.slot_id && slot.status === "full"}>
                  {date(slot.slot_date)} · {time(slot.start_time)}–{time(slot.end_time)} ({slot.available}/{slot.capacity})
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("common.familyMembers")} htmlFor="edit-family">
            <TextInput id="edit-family" type="number" min={0} value={editFamily} onChange={(event) => setEditFamily(event.target.value)} />
          </Field>
          <Field label={t("common.notes")} htmlFor="edit-notes">
            <TextInput id="edit-notes" value={editNotes} onChange={(event) => setEditNotes(event.target.value)} lang="mr" />
          </Field>
          {formError ? <Alert kind="error">{errorText(formError)}</Alert> : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(slotEditor)}
        title={`${t("pahareMgmt.slots")} · ${slotEditor ? date(slotEditor.slot_date) : ""}`}
        onClose={() => setSlotEditor(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSlotEditor(null)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={saveSlot}>{t("common.save")}</Button>
          </>
        }
      >
        <div className="stack">
          <p className="mb-0">
            {slotEditor ? `${time(slotEditor.start_time)} – ${time(slotEditor.end_time)}` : ""} ·{" "}
            {t("pahare.booked")}: {digits(String(slotEditor?.booked ?? 0))}
          </p>
          <Field label={t("pahare.capacity")} htmlFor="slot-capacity">
            <TextInput
              id="slot-capacity"
              type="number"
              min={1}
              value={slotCapacity}
              onChange={(event) => setSlotCapacity(event.target.value)}
            />
          </Field>
          <label className="checkbox-row">
            <input type="checkbox" checked={slotActive} onChange={(event) => setSlotActive(event.target.checked)} />
            {t("status.active")}
          </label>
        </div>
      </Modal>
    </div>
  );
}
