import { useCallback, useEffect, useState } from "react";
import type { AuditEntry, Paged } from "@shared/types";
import { ApiError, api } from "../../api";
import { useI18n } from "../../i18n";
import { useRealtime } from "../../realtime";
import { Alert, Card, EmptyState, Field, LoadingBlock, Pagination, Select, TextInput } from "../../components/ui";
import { useDebounced } from "../../lib/hooks";

const ACTIONS = [
  "devotee_created",
  "devotee_updated",
  "devotee_archived",
  "pahare_booking_created",
  "pahare_booking_updated",
  "pahare_booking_cancelled",
  "parayan_registration_created",
  "parayan_registration_updated",
  "aarti_registration_created",
  "aarti_registration_updated",
  "event_created",
  "event_updated",
  "event_cancelled",
  "slots_generated",
  "management_login",
  "settings_updated",
];

export function AuditPage() {
  const { t, errorText } = useI18n();
  const { revision } = useRealtime();
  const [data, setData] = useState<Paged<AuditEntry> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const debounced = useDebounced(query);

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), page_size: "30" });
    if (action) params.set("action", action);
    if (debounced.trim()) params.set("q", debounced.trim());
    api<Paged<AuditEntry>>(`/api/v1/management/audit?${params.toString()}`)
      .then((response) => {
        setData(response);
        setError(null);
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));
  }, [page, action, debounced]);

  useEffect(() => {
    load();
  }, [load, revision]);

  return (
    <div className="stack">
      {error ? <Alert kind="error" onRetry={load}>{errorText(error)}</Alert> : null}

      <div className="filter-bar">
        <Field label={t("audit.action")} htmlFor="audit-action">
          <Select id="audit-action" value={action} onChange={(event) => setAction(event.target.value)}>
            <option value="">{t("common.all")}</option>
            {ACTIONS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </Field>
        <div className="field" style={{ flex: 1, minWidth: 220 }}>
          <span className="label">{t("common.search")}</span>
          <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("audit.actor")} />
        </div>
      </div>

      {loading && !data ? <LoadingBlock /> : null}
      {data && data.items.length === 0 ? <EmptyState icon="🕘" title={t("audit.empty")} /> : null}

      {data && data.items.length > 0 ? (
        <Card>
          <div className="table-wrap">
            <table className="table table--cards">
              <thead>
                <tr>
                  <th>{t("common.date")}</th>
                  <th>{t("audit.actor")}</th>
                  <th>{t("audit.action")}</th>
                  <th>{t("audit.entity")}</th>
                  <th>{t("audit.details")}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((row) => (
                  <tr key={row.id}>
                    <td data-label={t("common.date")} className="nowrap">{new Date(row.created_at).toLocaleString()}</td>
                    <td data-label={t("audit.actor")}>{row.actor_name}</td>
                    <td data-label={t("audit.action")}>
                      <span className="badge badge--info">{row.action}</span>
                    </td>
                    <td data-label={t("audit.entity")}>
                      {row.entity_type}
                      {row.entity_id ? <div className="tiny muted">#{row.entity_id}</div> : null}
                    </td>
                    <td data-label={t("audit.details")} className="small" style={{ maxWidth: 380, wordBreak: "break-word" }}>
                      {row.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={30} total={data.total} onPage={setPage} />
        </Card>
      ) : null}
    </div>
  );
}
