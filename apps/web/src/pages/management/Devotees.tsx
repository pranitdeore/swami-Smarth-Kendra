import { useCallback, useEffect, useState } from "react";
import type { Devotee, Paged } from "@shared/types";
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
  TextArea,
  TextInput,
} from "../../components/ui";
import { useDebounced } from "../../lib/hooks";

type FormValues = {
  full_name_mr: string;
  full_name_en: string;
  mobile: string;
  village: string;
  address: string;
  age: string;
  gender: string;
  notes: string;
};

const EMPTY: FormValues = {
  full_name_mr: "",
  full_name_en: "",
  mobile: "",
  village: "",
  address: "",
  age: "",
  gender: "",
  notes: "",
};

type Duplicate = { id: number; full_name_mr: string; mobile: string; village: string; reason: string };

export function DevoteesPage() {
  const { t, digits, date, errorText } = useI18n();
  const { revision } = useRealtime();
  const [items, setItems] = useState<Devotee[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Devotee | null>(null);
  const [form, setForm] = useState<FormValues>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [duplicates, setDuplicates] = useState<Duplicate[]>([]);

  const [historyFor, setHistoryFor] = useState<Devotee | null>(null);
  const [history, setHistory] = useState<{
    pahare: { reference: string; slot?: { slot_date: string; start_time: string } | null; status: string }[];
    parayan: { reference: string; parayan_type?: { name_mr: string } | null; status: string }[];
    aarti: { reference: string; slot_date: string; status: string }[];
  } | null>(null);

  const debouncedQuery = useDebounced(query);
  const debouncedMobile = useDebounced(form.mobile);
  const debouncedName = useDebounced(form.full_name_mr);
  const pageSize = 20;

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
      include_archived: String(includeArchived),
    });
    if (debouncedQuery.trim()) params.set("q", debouncedQuery.trim());
    api<Paged<Devotee>>(`/api/v1/management/devotees?${params.toString()}`)
      .then((data) => {
        setItems(data.items);
        setTotal(data.total);
        setError(null);
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));
  }, [page, debouncedQuery, includeArchived]);

  useEffect(() => {
    load();
  }, [load, revision]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, includeArchived]);

  useEffect(() => {
    if (!showForm) return;
    const params = new URLSearchParams();
    if (debouncedMobile.replace(/\D/g, "").length >= 10) params.set("mobile", debouncedMobile);
    if (debouncedName.trim().length >= 2) params.set("name", debouncedName);
    if (editing) params.set("exclude_id", String(editing.id));
    if ([...params.keys()].length === 0) {
      setDuplicates([]);
      return;
    }
    api<Duplicate[]>(`/api/v1/management/devotees/duplicates?${params.toString()}`)
      .then(setDuplicates)
      .catch(() => setDuplicates([]));
  }, [showForm, debouncedMobile, debouncedName, editing]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setFormError(null);
    setDuplicates([]);
    setShowForm(true);
  };

  const openEdit = (devotee: Devotee) => {
    setEditing(devotee);
    setForm({
      full_name_mr: devotee.full_name_mr,
      full_name_en: devotee.full_name_en ?? "",
      mobile: devotee.mobile,
      village: devotee.village,
      address: devotee.address ?? "",
      age: devotee.age ? String(devotee.age) : "",
      gender: devotee.gender ?? "",
      notes: devotee.notes ?? "",
    });
    setFormError(null);
    setDuplicates([]);
    setShowForm(true);
  };

  const setField = (key: keyof FormValues, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    setSaving(true);
    setFormError(null);
    const body = {
      full_name_mr: form.full_name_mr.trim(),
      full_name_en: form.full_name_en.trim() || null,
      mobile: form.mobile.replace(/\D/g, ""),
      village: form.village.trim(),
      address: form.address.trim() || null,
      age: form.age ? Number(form.age) : null,
      gender: form.gender || null,
      notes: form.notes.trim() || null,
    };
    try {
      if (editing) {
        await api(`/api/v1/management/devotees/${editing.id}`, { method: "PATCH", body });
      } else {
        await api("/api/v1/management/devotees", { method: "POST", body });
      }
      setShowForm(false);
      load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSaving(false);
    }
  };

  const toggleArchive = async (devotee: Devotee) => {
    try {
      await api(`/api/v1/management/devotees/${devotee.id}/${devotee.is_archived ? "restore" : "archive"}`, {
        method: "POST",
      });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const openHistory = async (devotee: Devotee) => {
    setHistoryFor(devotee);
    setHistory(null);
    try {
      const data = await api<typeof history>(`/api/v1/management/devotees/${devotee.id}/history`);
      setHistory(data);
    } catch {
      setHistory({ pahare: [], parayan: [], aarti: [] });
    }
  };

  return (
    <div className="stack">
      <div className="row-between">
        <span />
        <Button onClick={openCreate}>+ {t("devotees.add")}</Button>
      </div>

      <div className="filter-bar">
        <div className="field" style={{ flex: 1 }}>
          <span className="label">{t("common.search")}</span>
          <TextInput
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("common.searchPlaceholder")}
          />
        </div>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(event) => setIncludeArchived(event.target.checked)}
          />
          {t("devotees.includeArchived")}
        </label>
      </div>

      {error ? <Alert kind="error" onRetry={load}>{errorText(error)}</Alert> : null}

      {loading && items.length === 0 ? <LoadingBlock /> : null}

      {!loading && items.length === 0 ? (
        <EmptyState icon="👥" title={t("devotees.empty")} action={<Button onClick={openCreate} className="mt-4">+ {t("devotees.add")}</Button>} />
      ) : (
        <>
          <div className="table-wrap">
            <table className="table table--cards">
              <thead>
                <tr>
                  <th>{t("common.name")}</th>
                  <th>{t("common.mobile")}</th>
                  <th>{t("common.village")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((devotee) => (
                  <tr key={devotee.id}>
                    <td data-label={t("common.name")}>
                      <strong>{devotee.full_name_mr}</strong>
                      {devotee.full_name_en ? <div className="tiny muted">{devotee.full_name_en}</div> : null}
                    </td>
                    <td data-label={t("common.mobile")} className="nowrap">{digits(devotee.mobile)}</td>
                    <td data-label={t("common.village")}>{devotee.village}</td>
                    <td data-label={t("common.status")}>
                      {devotee.is_archived ? (
                        <span className="badge badge--neutral">{t("devotees.archive")}</span>
                      ) : (
                        <StatusBadge status="active" />
                      )}
                    </td>
                    <td className="cell-actions">
                      <div className="cell-actions">
                        <Button variant="secondary" size="sm" onClick={() => openEdit(devotee)}>
                          {t("common.edit")}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => openHistory(devotee)}>
                          {t("devotees.history")}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => toggleArchive(devotee)}>
                          {devotee.is_archived ? t("devotees.restore") : t("devotees.archive")}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} total={total} onPage={setPage} />
        </>
      )}

      <Modal
        open={showForm}
        title={editing ? t("devotees.edit") : t("devotees.add")}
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
          <Field label={t("form.fullNameMr")} htmlFor="d-name" required>
            <TextInput id="d-name" value={form.full_name_mr} onChange={(event) => setField("full_name_mr", event.target.value)} lang="mr" />
          </Field>
          <Field label={t("form.fullNameEn")} htmlFor="d-name-en">
            <TextInput id="d-name-en" value={form.full_name_en} onChange={(event) => setField("full_name_en", event.target.value)} />
          </Field>
          <Field label={t("common.mobile")} htmlFor="d-mobile" required hint={t("form.mobileHint")}>
            <TextInput id="d-mobile" value={form.mobile} onChange={(event) => setField("mobile", event.target.value)} inputMode="numeric" />
          </Field>
          <Field label={t("common.village")} htmlFor="d-village">
            <TextInput id="d-village" value={form.village} onChange={(event) => setField("village", event.target.value)} lang="mr" />
          </Field>
          <Field label={t("common.address")} htmlFor="d-address">
            <TextInput id="d-address" value={form.address} onChange={(event) => setField("address", event.target.value)} lang="mr" />
          </Field>
          <Field label={t("common.age")} htmlFor="d-age">
            <TextInput id="d-age" type="number" value={form.age} onChange={(event) => setField("age", event.target.value)} />
          </Field>
          <Field label={t("common.gender")} htmlFor="d-gender">
            <Select id="d-gender" value={form.gender} onChange={(event) => setField("gender", event.target.value)}>
              <option value="">—</option>
              <option value="male">{t("common.male")}</option>
              <option value="female">{t("common.female")}</option>
              <option value="other">{t("common.other")}</option>
            </Select>
          </Field>
          <div className="span-2">
            <Field label={t("common.notes")} htmlFor="d-notes">
              <TextArea id="d-notes" value={form.notes} onChange={(event) => setField("notes", event.target.value)} lang="mr" />
            </Field>
          </div>
        </div>

        {duplicates.length > 0 ? (
          <Alert kind="warning">
            <strong>{t("devotees.duplicateWarning")}</strong>
            <ul style={{ margin: "0.4rem 0 0", paddingLeft: "1.2rem" }}>
              {duplicates.map((duplicate) => (
                <li key={`${duplicate.id}-${duplicate.reason}`}>
                  {duplicate.full_name_mr} · {digits(duplicate.mobile)} · {duplicate.village} ({duplicate.reason})
                </li>
              ))}
            </ul>
          </Alert>
        ) : null}
        {formError ? <Alert kind="error">{errorText(formError)}</Alert> : null}
      </Modal>

      <Modal
        open={Boolean(historyFor)}
        title={`${t("devotees.history")} — ${historyFor?.full_name_mr ?? ""}`}
        onClose={() => setHistoryFor(null)}
        wide
      >
        {!history ? (
          <LoadingBlock />
        ) : (
          <div className="stack">
            <Card title={t("pahare.seva")}>
              <ul className="mini-list">
                {history.pahare.map((row) => (
                  <li key={row.reference}>
                    <span>
                      {row.reference} · {date(row.slot?.slot_date)}
                    </span>
                    <StatusBadge status={row.status} />
                  </li>
                ))}
                {history.pahare.length === 0 ? <li className="muted">{t("common.none")}</li> : null}
              </ul>
            </Card>
            <Card title={t("parayan.title")}>
              <ul className="mini-list">
                {history.parayan.map((row) => (
                  <li key={row.reference}>
                    <span>
                      {row.reference} · {row.parayan_type?.name_mr}
                    </span>
                    <StatusBadge status={row.status} />
                  </li>
                ))}
                {history.parayan.length === 0 ? <li className="muted">{t("common.none")}</li> : null}
              </ul>
            </Card>
            <Card title={t("aarti.title")}>
              <ul className="mini-list">
                {history.aarti.map((row) => (
                  <li key={row.reference}>
                    <span>
                      {row.reference} · {date(row.slot_date)}
                    </span>
                    <StatusBadge status={row.status} />
                  </li>
                ))}
                {history.aarti.length === 0 ? <li className="muted">{t("common.none")}</li> : null}
              </ul>
            </Card>
          </div>
        )}
      </Modal>
    </div>
  );
}
