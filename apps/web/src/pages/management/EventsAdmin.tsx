import { useCallback, useEffect, useState } from "react";
import type { EventDetail } from "@shared/types";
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
  Select,
  StatusBadge,
  TextArea,
  TextInput,
} from "../../components/ui";

type EventForm = {
  name_mr: string;
  name_en: string;
  event_type: string;
  start_date: string;
  end_date: string;
  registration_start: string;
  registration_end: string;
  description_mr: string;
  description_en: string;
  status: string;
};

const today = () => new Date().toISOString().slice(0, 10);
const EMPTY: EventForm = {
  name_mr: "",
  name_en: "",
  event_type: "festival",
  start_date: today(),
  end_date: today(),
  registration_start: today(),
  registration_end: today(),
  description_mr: "",
  description_en: "",
  status: "draft",
};

export function EventsAdminPage() {
  const { t, lang, date, digits, errorText } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { revision } = useRealtime();
  const [events, setEvents] = useState<EventDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<EventForm>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [configId, setConfigId] = useState<number | null>(null);
  const [detail, setDetail] = useState<EventDetail | null>(null);
  const [slotForm, setSlotForm] = useState({
    start_date: today(),
    end_date: today(),
    slot_minutes: "60",
    day_start: "00:00",
    day_end: "24:00",
    capacity: "2",
    replace_existing: false,
  });
  const [configError, setConfigError] = useState<string | null>(null);
  const [configMessage, setConfigMessage] = useState<string | null>(null);
  const [typeForm, setTypeForm] = useState({ name_mr: "", name_en: "" });
  const [aartiForm, setAartiForm] = useState({ aarti_time: "08:30", label_mr: "आरती", label_en: "Aarti" });

  const load = useCallback(() => {
    setLoading(true);
    api<EventDetail[]>("/api/v1/management/events")
      .then((data) => {
        setEvents(data);
        setError(null);
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load, revision]);

  const loadDetail = useCallback(async (id: number) => {
    try {
      const data = await api<EventDetail>(`/api/v1/management/events/${id}`);
      setDetail(data);
      setSlotForm({
        start_date: data.start_date,
        end_date: data.end_date,
        slot_minutes: "60",
        day_start: "00:00",
        day_end: "24:00",
        capacity: "2",
        replace_existing: false,
      });
    } catch (err) {
      setConfigError(err instanceof ApiError ? err.detail : "generic");
    }
  }, []);

  useEffect(() => {
    if (configId) void loadDetail(configId);
  }, [configId, loadDetail]);

  const setField = (key: keyof EventForm, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY);
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (event: EventDetail) => {
    setEditingId(event.id);
    setForm({
      name_mr: event.name_mr,
      name_en: event.name_en,
      event_type: event.event_type,
      start_date: event.start_date,
      end_date: event.end_date,
      registration_start: event.registration_start ?? "",
      registration_end: event.registration_end ?? "",
      description_mr: event.description_mr ?? "",
      description_en: event.description_en ?? "",
      status: event.status,
    });
    setFormError(null);
    setShowForm(true);
  };

  const save = async () => {
    setSaving(true);
    setFormError(null);
    const body = {
      name_mr: form.name_mr.trim(),
      name_en: form.name_en.trim(),
      event_type: form.event_type,
      start_date: form.start_date,
      end_date: form.end_date,
      registration_start: form.registration_start || null,
      registration_end: form.registration_end || null,
      description_mr: form.description_mr || null,
      description_en: form.description_en || null,
      status: form.status,
    };
    try {
      if (editingId) {
        await api(`/api/v1/management/events/${editingId}`, { method: "PATCH", body });
      } else {
        await api("/api/v1/management/events", { method: "POST", body });
      }
      setShowForm(false);
      load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (event: EventDetail) => {
    const next = event.status === "active" ? "draft" : "active";
    try {
      await api(`/api/v1/management/events/${event.id}`, { method: "PATCH", body: { status: next } });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const generateSlots = async () => {
    if (!configId) return;
    setConfigError(null);
    setConfigMessage(null);
    try {
      const response = await api<{ created: number }>(
        `/api/v1/management/events/${configId}/pahare/slots`,
        {
          method: "POST",
          body: {
            start_date: slotForm.start_date,
            end_date: slotForm.end_date,
            slot_minutes: Number(slotForm.slot_minutes),
            day_start: slotForm.day_start,
            day_end: slotForm.day_end,
            capacity: Number(slotForm.capacity),
            replace_existing: slotForm.replace_existing,
          },
        },
      );
      setConfigMessage(`${t("eventsMgmt.slotsGenerated")}: ${response.created}`);
      await loadDetail(configId);
      load();
    } catch (err) {
      setConfigError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const addType = async () => {
    if (!configId || !typeForm.name_mr.trim() || !typeForm.name_en.trim()) return;
    try {
      await api(`/api/v1/management/events/${configId}/parayan-types`, { method: "POST", body: typeForm });
      setTypeForm({ name_mr: "", name_en: "" });
      await loadDetail(configId);
    } catch (err) {
      setConfigError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const removeType = async (typeId: number) => {
    if (!configId) return;
    try {
      await api(`/api/v1/management/events/${configId}/parayan-types/${typeId}`, { method: "DELETE" });
      await loadDetail(configId);
    } catch (err) {
      setConfigError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const addAarti = async () => {
    if (!configId) return;
    try {
      await api(`/api/v1/management/events/${configId}/aarti-times`, { method: "POST", body: aartiForm });
      await loadDetail(configId);
    } catch (err) {
      setConfigError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const removeAarti = async (aartiId: number) => {
    if (!configId) return;
    try {
      await api(`/api/v1/management/events/${configId}/aarti-times/${aartiId}`, { method: "DELETE" });
      await loadDetail(configId);
    } catch (err) {
      setConfigError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  return (
    <div className="stack">
      <div className="row-between">
        <h2 style={{ margin: 0 }}>{t("management.events")}</h2>
        {/* Event creation, publication and cancellation belong to the admin. */}
        {isAdmin ? <Button onClick={openCreate}>+ {t("eventsMgmt.create")}</Button> : null}
      </div>

      {error ? <Alert kind="error" onRetry={load}>{errorText(error)}</Alert> : null}
      {loading && events.length === 0 ? <LoadingBlock /> : null}
      {!loading && events.length === 0 ? <EmptyState icon="🗓️" title={t("eventsMgmt.empty")} /> : null}

      <div className="grid grid-2">
        {events.map((event) => (
          <Card key={event.id}>
            <div className="row-between">
              <div>
                <h3 style={{ margin: 0 }}>{lang === "mr" ? event.name_mr : event.name_en}</h3>
                <div className="small muted">
                  {date(event.start_date)} — {date(event.end_date)}
                </div>
              </div>
              <StatusBadge status={event.status} />
            </div>
            <p className="small" style={{ marginTop: "0.6rem" }}>
              {lang === "mr" ? event.description_mr : event.description_en}
            </p>
            <div className="row small muted">
              <span>🕉️ {digits(String(event.pahare_registered))}/{digits(String(event.pahare_capacity))}</span>
              <span>📖 {digits(String(event.parayan_count))}</span>
              <span>🪔 {digits(String(event.aarti_count))}</span>
              <span>🗓️ {digits(String(event.pahare_slot_count))} {t("pahareMgmt.slots")}</span>
            </div>
            <div className="row mt-4">
              {isAdmin ? (
                <Button variant="secondary" size="sm" onClick={() => openEdit(event)}>
                  {t("eventsMgmt.edit")}
                </Button>
              ) : null}
              <Button variant="ghost" size="sm" onClick={() => setConfigId(event.id)}>
                ⚙️ {t("eventsMgmt.slotConfig")}
              </Button>
              {isAdmin ? (
                <Button variant="ghost" size="sm" onClick={() => toggleStatus(event)}>
                  {event.status === "active" ? t("eventsMgmt.deactivate") : t("eventsMgmt.activate")}
                </Button>
              ) : null}
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={showForm}
        title={editingId ? t("eventsMgmt.edit") : t("eventsMgmt.create")}
        onClose={() => setShowForm(false)}
        wide
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowForm(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? t("common.saving") : t("common.save")}
            </Button>
          </>
        }
      >
        <div className="form-grid">
          <Field label={t("eventsMgmt.nameMr")} htmlFor="e-name-mr" required>
            <TextInput id="e-name-mr" value={form.name_mr} onChange={(event) => setField("name_mr", event.target.value)} lang="mr" />
          </Field>
          <Field label={t("eventsMgmt.nameEn")} htmlFor="e-name-en" required>
            <TextInput id="e-name-en" value={form.name_en} onChange={(event) => setField("name_en", event.target.value)} />
          </Field>
          <Field label={t("eventsMgmt.type")} htmlFor="e-type">
            <Select id="e-type" value={form.event_type} onChange={(event) => setField("event_type", event.target.value)}>
              <option value="festival">उत्सव / Festival</option>
              <option value="jayanti">जयंती / Jayanti</option>
              <option value="purnima">पौर्णिमा / Purnima</option>
              <option value="parayan">पारायण / Parayan</option>
              <option value="other">इतर / Other</option>
            </Select>
          </Field>
          <Field label={t("common.status")} htmlFor="e-status">
            <Select id="e-status" value={form.status} onChange={(event) => setField("status", event.target.value)}>
              <option value="draft">{t("status.draft")}</option>
              <option value="active">{t("status.active")}</option>
              <option value="completed">{t("status.completed")}</option>
              <option value="cancelled">{t("status.cancelled")}</option>
            </Select>
          </Field>
          <Field label={t("eventsMgmt.startDate")} htmlFor="e-start" required>
            <TextInput id="e-start" type="date" value={form.start_date} onChange={(event) => setField("start_date", event.target.value)} />
          </Field>
          <Field label={t("eventsMgmt.endDate")} htmlFor="e-end" required>
            <TextInput id="e-end" type="date" value={form.end_date} onChange={(event) => setField("end_date", event.target.value)} />
          </Field>
          <Field label={t("eventsMgmt.registrationStart")} htmlFor="e-reg-start">
            <TextInput id="e-reg-start" type="date" value={form.registration_start} onChange={(event) => setField("registration_start", event.target.value)} />
          </Field>
          <Field label={t("eventsMgmt.registrationEnd")} htmlFor="e-reg-end">
            <TextInput id="e-reg-end" type="date" value={form.registration_end} onChange={(event) => setField("registration_end", event.target.value)} />
          </Field>
          <div className="span-2">
            <Field label={`${t("eventsMgmt.description")} (मराठी)`} htmlFor="e-desc-mr">
              <TextArea id="e-desc-mr" value={form.description_mr} onChange={(event) => setField("description_mr", event.target.value)} lang="mr" />
            </Field>
          </div>
          <div className="span-2">
            <Field label={`${t("eventsMgmt.description")} (English)`} htmlFor="e-desc-en">
              <TextArea id="e-desc-en" value={form.description_en} onChange={(event) => setField("description_en", event.target.value)} />
            </Field>
          </div>
        </div>
        {formError ? <Alert kind="error">{errorText(formError)}</Alert> : null}
      </Modal>

      <Modal
        open={configId !== null}
        title={`${t("eventsMgmt.slotConfig")} — ${detail ? (lang === "mr" ? detail.name_mr : detail.name_en) : ""}`}
        onClose={() => {
          setConfigId(null);
          setDetail(null);
          setConfigError(null);
          setConfigMessage(null);
        }}
        wide
      >
        {!detail ? (
          <LoadingBlock />
        ) : (
          <div className="stack-lg">
            {configError ? <Alert kind="error">{errorText(configError)}</Alert> : null}
            {configMessage ? <Alert kind="success">{configMessage}</Alert> : null}

            <Card title={t("eventsMgmt.slotConfig")}>
              <div className="form-grid">
                <Field label={t("eventsMgmt.startDate")} htmlFor="s-start">
                  <TextInput id="s-start" type="date" value={slotForm.start_date} onChange={(event) => setSlotForm({ ...slotForm, start_date: event.target.value })} />
                </Field>
                <Field label={t("eventsMgmt.endDate")} htmlFor="s-end">
                  <TextInput id="s-end" type="date" value={slotForm.end_date} onChange={(event) => setSlotForm({ ...slotForm, end_date: event.target.value })} />
                </Field>
                <Field label={t("eventsMgmt.slotMinutes")} htmlFor="s-minutes">
                  <Select id="s-minutes" value={slotForm.slot_minutes} onChange={(event) => setSlotForm({ ...slotForm, slot_minutes: event.target.value })}>
                    <option value="30">30</option>
                    <option value="60">60</option>
                    <option value="120">120</option>
                    <option value="180">180</option>
                  </Select>
                </Field>
                <Field label={t("eventsMgmt.dayStart")} htmlFor="s-day-start">
                  <TextInput id="s-day-start" type="time" value={slotForm.day_start} onChange={(event) => setSlotForm({ ...slotForm, day_start: event.target.value })} />
                </Field>
                <Field label={t("eventsMgmt.dayEnd")} htmlFor="s-day-end">
                  <TextInput id="s-day-end" value={slotForm.day_end} onChange={(event) => setSlotForm({ ...slotForm, day_end: event.target.value })} placeholder="24:00" />
                </Field>
                <Field label={t("eventsMgmt.capacity")} htmlFor="s-capacity">
                  <TextInput id="s-capacity" type="number" min={1} value={slotForm.capacity} onChange={(event) => setSlotForm({ ...slotForm, capacity: event.target.value })} />
                </Field>
                <label className="checkbox-row span-2">
                  <input
                    type="checkbox"
                    checked={slotForm.replace_existing}
                    onChange={(event) => setSlotForm({ ...slotForm, replace_existing: event.target.checked })}
                  />
                  बदलण्यापूर्वी जुन्या रिकाम्या स्लॉट काढा
                </label>
              </div>
              <div className="row mt-4">
                <Button onClick={generateSlots}>{t("eventsMgmt.generateSlots")}</Button>
                <span className="small muted">
                  {digits(String(detail.pahare_slot_count))} {t("pahareMgmt.slots")} ·{" "}
                  {digits(String(detail.pahare_capacity))} {t("pahare.capacity")}
                </span>
              </div>
            </Card>

            <Card title={t("eventsMgmt.parayanTypes")}>
              <ul className="mini-list">
                {detail.parayan_types.map((type) => (
                  <li key={type.id}>
                    <span>
                      {type.name_mr} <span className="muted">/ {type.name_en}</span>
                      {!type.is_active ? <span className="badge badge--neutral">off</span> : null}
                    </span>
                    <Button variant="ghost" size="sm" onClick={() => removeType(type.id)}>
                      {t("common.delete")}
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="row mt-4">
                <TextInput
                  placeholder="नाव (मराठी)"
                  value={typeForm.name_mr}
                  onChange={(event) => setTypeForm({ ...typeForm, name_mr: event.target.value })}
                  lang="mr"
                  style={{ flex: 1 }}
                />
                <TextInput
                  placeholder="Name (English)"
                  value={typeForm.name_en}
                  onChange={(event) => setTypeForm({ ...typeForm, name_en: event.target.value })}
                  style={{ flex: 1 }}
                />
                <Button variant="secondary" onClick={addType}>
                  {t("eventsMgmt.addType")}
                </Button>
              </div>
            </Card>

            <Card title={t("eventsMgmt.aartiTimes")}>
              <ul className="mini-list">
                {detail.aarti_times.map((time) => (
                  <li key={time.id}>
                    <span>
                      {time.aarti_time.slice(0, 5)} · {time.label_mr}
                      {!time.is_active ? <span className="badge badge--neutral">off</span> : null}
                    </span>
                    <Button variant="ghost" size="sm" onClick={() => removeAarti(time.id)}>
                      {t("common.delete")}
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="row mt-4">
                <TextInput
                  type="time"
                  value={aartiForm.aarti_time}
                  onChange={(event) => setAartiForm({ ...aartiForm, aarti_time: event.target.value })}
                />
                <TextInput
                  placeholder="लेबल (मराठी)"
                  value={aartiForm.label_mr}
                  onChange={(event) => setAartiForm({ ...aartiForm, label_mr: event.target.value })}
                  lang="mr"
                />
                <TextInput
                  placeholder="Label (English)"
                  value={aartiForm.label_en}
                  onChange={(event) => setAartiForm({ ...aartiForm, label_en: event.target.value })}
                />
                <Button variant="secondary" onClick={addAarti}>
                  {t("eventsMgmt.addTime")}
                </Button>
              </div>
            </Card>
          </div>
        )}
      </Modal>
    </div>
  );
}
