import { useEffect, useState } from "react";
import type { EventDetail } from "@shared/types";
import { ApiError, API_BASE, api, downloadReport } from "../../api";
import { useI18n } from "../../i18n";
import { Alert, Button, Card, Field, Select } from "../../components/ui";

const REPORTS = [
  { key: "pahare", path: "pahare", eventScoped: true },
  { key: "parayan", path: "parayan", eventScoped: true },
  { key: "aarti", path: "aarti", eventScoped: true },
  { key: "devotees", path: "devotees", eventScoped: false },
  { key: "attendance", path: "attendance", eventScoped: true },
  { key: "slots", path: "slots", eventScoped: true },
  { key: "villages", path: "villages", eventScoped: true },
  { key: "summary", path: "event-summary", eventScoped: false },
  { key: "activity", path: "activity", eventScoped: false },
] as const;

export function ReportsPage() {
  const { t, lang, errorText } = useI18n();
  const [events, setEvents] = useState<EventDetail[]>([]);
  const [eventId, setEventId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<EventDetail[]>("/api/v1/management/events")
      .then(setEvents)
      .catch(() => setEvents([]));
  }, []);

  const query = (path: string, format: string, scoped: boolean) => {
    const params = new URLSearchParams({ format });
    if (scoped && eventId) params.set("event_id", eventId);
    return `/api/v1/reports/${path}?${params.toString()}`;
  };

  const download = async (path: string, format: string, scoped: boolean, base: string) => {
    setBusy(`${path}-${format}`);
    setError(null);
    try {
      await downloadReport(query(path, format, scoped), `${base}.${format}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setBusy(null);
    }
  };

  const openPdf = async (path: string, scoped: boolean) => {
    setBusy(`${path}-print`);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}${query(path, "pdf", scoped)}`, { credentials: "include", headers: buildAuthHeader() });
      if (!response.ok) throw new Error("failed");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const win = window.open(url, "_blank");
      if (!win) window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setError("generic");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="stack">
      <div className="row-between">
        <div>
          <h2 style={{ margin: 0 }}>{t("reports.title")}</h2>
          <p className="small muted" style={{ margin: 0 }}>
            {t("reports.subtitle")}
          </p>
        </div>
      </div>

      {error ? <Alert kind="error" onRetry={() => setError(null)}>{errorText(error)}</Alert> : null}

      <div className="filter-bar">
        <Field label={t("common.event")} htmlFor="r-event">
          <Select id="r-event" value={eventId} onChange={(event) => setEventId(event.target.value)}>
            <option value="">{t("common.all")}</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {lang === "mr" ? event.name_mr : event.name_en}
              </option>
            ))}
          </Select>
        </Field>
        <span className="small muted">{t("reports.printHint")}</span>
      </div>

      <div className="grid grid-2">
        {REPORTS.map((report) => (
          <Card key={report.key} title={t(`reports.${report.key}` as never)}>
            <div className="row">
              <Button
                variant="secondary"
                size="sm"
                disabled={busy === `${report.path}-csv`}
                onClick={() => download(report.path, "csv", report.eventScoped, report.path)}
              >
                ⬇ {t("reports.csv")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy === `${report.path}-xlsx`}
                onClick={() => download(report.path, "xlsx", report.eventScoped, report.path)}
              >
                ⬇ {t("reports.xlsx")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy === `${report.path}-pdf`}
                onClick={() => download(report.path, "pdf", report.eventScoped, report.path)}
              >
                ⬇ {t("reports.pdf")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy === `${report.path}-print`}
                onClick={() => openPdf(report.path, report.eventScoped)}
              >
                🖨 {t("common.print")}
              </Button>
            </div>
            {report.eventScoped ? (
              <p className="tiny muted mt-4 mb-0">
                {eventId ? events.find((event) => String(event.id) === eventId)?.name_mr : t("common.all")}
              </p>
            ) : null}
          </Card>
        ))}
      </div>
    </div>
  );
}

function buildAuthHeader(): Record<string, string> {
  const token = localStorage.getItem("ssm_management_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}
