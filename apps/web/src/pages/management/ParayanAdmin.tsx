import { useCallback, useEffect, useMemo, useState } from "react";
import type { EventDetail, Paged, ParayanRegistration, ParayanType } from "@shared/types";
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

export function ParayanAdminPage() {
  const { t, lang, date, digits, errorText } = useI18n();
  const { revision } = useRealtime();
  const [events, setEvents] = useState<EventDetail[]>([]);
  const [eventId, setEventId] = useState<number | null>(null);
  const [types, setTypes] = useState<ParayanType[]>([]);
  const [rows, setRows] = useState<Paged<ParayanRegistration> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("registered");
  const [page, setPage] = useState(1);
  const debounced = useDebounced(query);

  const [showNew, setShowNew] = useState(false);
  const [selection, setSelection] = useState<DevoteeSelection | null>(null);
  const [newTypeId, setNewTypeId] = useState<number | null>(null);
  const [newNotes, setNewNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<ParayanRegistration | null>(null);
  const [editTypeId, setEditTypeId] = useState<number | null>(null);
  const [editNotes, setEditNotes] = useState("");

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
    if (!eventId) return;
    api<ParayanType[]>(`/api/v1/management/parayan/types?event_id=${eventId}`)
      .then((data) => {
        setTypes(data);
        setNewTypeId(data[0]?.id ?? null);
      })
      .catch(() => setTypes([]));
  }, [eventId]);

  const load = useCallback(() => {
    if (!eventId) return;
    setLoading(true);
    const params = new URLSearchParams({ event_id: String(eventId), page: String(page), page_size: "25" });
    if (typeFilter) params.set("parayan_type_id", typeFilter);
    if (statusFilter) params.set("status", statusFilter);
    if (debounced.trim()) params.set("q", debounced.trim());
    api<Paged<ParayanRegistration>>(`/api/v1/management/parayan/registrations?${params.toString()}`)
      .then((data) => {
        setRows(data);
        setError(null);
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));
  }, [eventId, typeFilter, statusFilter, debounced, page]);

  useEffect(() => {
    load();
  }, [load, revision]);

  const submitNew = async () => {
    if (!eventId || !newTypeId || !selection) {
      setFormError("devotee_required");
      return;
    }
    setSaving(true);
    setFormError(null);
    const body: Record<string, unknown> = { event_id: eventId, parayan_type_id: newTypeId, notes: newNotes || null };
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
      await api("/api/v1/management/parayan/registrations", { method: "POST", body });
      setShowNew(false);
      setPage(1);
      load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSaving(false);
    }
  };

  const markAttendance = async (row: ParayanRegistration, attendance: "present" | "absent") => {
    try {
      await api(`/api/v1/management/parayan/registrations/${row.id}/attendance`, {
        method: "POST",
        body: { attendance },
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const cancel = async (row: ParayanRegistration) => {
    try {
      await api(`/api/v1/management/parayan/registrations/${row.id}/cancel`, { method: "POST", body: {} });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const openEdit = (row: ParayanRegistration) => {
    setEditing(row);
    setEditTypeId(row.parayan_type_id);
    setEditNotes(row.notes ?? "");
    setFormError(null);
  };

  const submitEdit = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await api(`/api/v1/management/parayan/registrations/${editing.id}`, {
        method: "PATCH",
        body: { parayan_type_id: editTypeId, notes: editNotes || null },
      });
      setEditing(null);
      load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack">
      <div className="row-between">
        <h2 style={{ margin: 0 }}>{t("management.parayan")}</h2>
        <Button onClick={() => setShowNew(true)} disabled={types.length === 0}>
          + {t("parayan.title")}
        </Button>
      </div>

      {error ? <Alert kind="error" onRetry={load}>{errorText(error)}</Alert> : null}

      <div className="filter-bar">
        <Field label={t("common.event")} htmlFor="pa-event">
          <Select
            id="pa-event"
            value={eventId ?? ""}
            onChange={(event) => {
              setEventId(Number(event.target.value));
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
        <Field label={t("parayan.selectType")} htmlFor="pa-type">
          <Select id="pa-type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
            <option value="">{t("common.all")}</option>
            {types.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name_mr}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("common.status")} htmlFor="pa-status">
          <Select id="pa-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="">{t("common.all")}</option>
            <option value="registered">{t("status.registered")}</option>
            <option value="cancelled">{t("status.cancelled")}</option>
          </Select>
        </Field>
        <div className="field" style={{ flex: 1, minWidth: 200 }}>
          <span className="label">{t("common.search")}</span>
          <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("common.searchPlaceholder")} />
        </div>
      </div>

      {loading && !rows ? <LoadingBlock /> : null}
      {rows && rows.items.length === 0 ? <EmptyState icon="📖" title={t("pahareMgmt.noBookings")} /> : null}

      {rows && rows.items.length > 0 ? (
        <Card>
          <div className="table-wrap">
            <table className="table table--cards">
              <thead>
                <tr>
                  <th>{t("common.reference")}</th>
                  <th>{t("common.name")}</th>
                  <th>{t("parayan.selectType")}</th>
                  <th>{t("parayan.registrationDate")}</th>
                  <th>{t("common.attendance")}</th>
                  <th>{t("common.status")}</th>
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
                    <td data-label={t("parayan.selectType")}>{lang === "mr" ? row.parayan_type?.name_mr : row.parayan_type?.name_en}</td>
                    <td data-label={t("parayan.registrationDate")} className="nowrap">{date(row.registration_date)}</td>
                    <td data-label={t("common.attendance")}>
                      <StatusBadge status={row.attendance} />
                    </td>
                    <td data-label={t("common.status")}>
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="cell-actions">
                      <div className="cell-actions">
                        {row.status === "registered" ? (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => markAttendance(row, "present")}>
                              ✓
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => markAttendance(row, "absent")}>
                              ✗
                            </Button>
                            <Button variant="secondary" size="sm" onClick={() => openEdit(row)}>
                              {t("common.edit")}
                            </Button>
                            <Button variant="danger" size="sm" onClick={() => cancel(row)}>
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
          <Pagination page={page} pageSize={25} total={rows.total} onPage={setPage} />
        </Card>
      ) : null}

      <Modal
        open={showNew}
        title={t("parayan.title")}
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
          <Field label={t("parayan.selectType")} htmlFor="new-type" required>
            <Select id="new-type" value={newTypeId ?? ""} onChange={(event) => setNewTypeId(Number(event.target.value))}>
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name_mr} / {type.name_en}
                </option>
              ))}
            </Select>
          </Field>
          <DevoteePicker value={selection} onChange={setSelection} />
          <Field label={t("common.notes")} htmlFor="new-parayan-notes">
            <TextInput id="new-parayan-notes" value={newNotes} onChange={(event) => setNewNotes(event.target.value)} lang="mr" />
          </Field>
          {formError ? <Alert kind="error">{errorText(formError)}</Alert> : null}
          {event ? <p className="tiny muted mb-0">{lang === "mr" ? event.name_mr : event.name_en}</p> : null}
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
              {saving ? t("common.saving") : t("common.save")}
            </Button>
          </>
        }
      >
        <div className="stack">
          <p className="small muted mb-0">
            {editing?.devotee?.full_name_mr} · {editing?.reference}
          </p>
          <Field label={t("parayan.selectType")} htmlFor="edit-type">
            <Select id="edit-type" value={editTypeId ?? ""} onChange={(event) => setEditTypeId(Number(event.target.value))}>
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name_mr}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("common.notes")} htmlFor="edit-parayan-notes">
            <TextInput id="edit-parayan-notes" value={editNotes} onChange={(event) => setEditNotes(event.target.value)} lang="mr" />
          </Field>
          {formError ? <Alert kind="error">{errorText(formError)}</Alert> : null}
        </div>
      </Modal>
    </div>
  );
}
