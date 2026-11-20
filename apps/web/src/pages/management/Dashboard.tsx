import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { DashboardData } from "@shared/types";
import { ApiError, api } from "../../api";
import { useI18n } from "../../i18n";
import { useRealtime } from "../../realtime";
import { Alert, Card, LoadingBlock, StatusBadge } from "../../components/ui";

export function DashboardPage() {
  const { t, lang, date, digits, errorText } = useI18n();
  const { revision } = useRealtime();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api<DashboardData>("/api/v1/management/dashboard")
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load, revision]);

  if (loading && !data) return <LoadingBlock />;
  if (error && !data) return <Alert kind="error" onRetry={load}>{errorText(error)}</Alert>;
  if (!data) return null;

  const stats = [
    { label: t("dashboard.devotees"), value: data.devotees, icon: "👥", to: "/management/devotees" },
    { label: t("dashboard.pahareRegistrations"), value: data.pahare_registrations, icon: "🕉️", to: "/management/pahare" },
    { label: t("dashboard.availableSlots"), value: data.pahare_available_slots, icon: "🟢", to: "/management/pahare" },
    { label: t("dashboard.parayanRegistrations"), value: data.parayan_registrations, icon: "📖", to: "/management/parayan" },
    { label: t("dashboard.aartiRegistrations"), value: data.aarti_registrations, icon: "🪔", to: "/management/aarti" },
    { label: t("dashboard.activeEvents"), value: data.active_events, icon: "🗓️", to: "/management/events" },
    { label: t("dashboard.todayRegistrations"), value: data.today_registrations, icon: "✨", to: "/management/reports" },
    { label: t("dashboard.attendancePending"), value: data.attendance_pending, icon: "✅", to: "/management/reports" },
  ];

  return (
    <div className="stack-lg">
      {error ? <Alert kind="error" onRetry={load}>{errorText(error)}</Alert> : null}

      <div className="grid grid-4">
        {stats.map((stat) => (
          <Link key={stat.label} to={stat.to} className="stat-card" style={{ textDecoration: "none" }}>
            <span aria-hidden="true">{stat.icon}</span>
            <span className="stat-card__value">{digits(String(stat.value))}</span>
            <span className="stat-card__label">{stat.label}</span>
          </Link>
        ))}
      </div>

      <div className="mgmt-grid">
        <Card title={t("dashboard.eventSummary")}>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("common.event")}</th>
                  <th>{t("common.date")}</th>
                  <th>{t("common.status")}</th>
                  <th>🕉️</th>
                  <th>📖</th>
                  <th>🪔</th>
                </tr>
              </thead>
              <tbody>
                {data.event_summary.map((event) => (
                  <tr key={event.event_id}>
                    <td>{lang === "mr" ? event.name_mr : event.name_en}</td>
                    <td className="nowrap">{date(event.start_date)}</td>
                    <td>
                      <StatusBadge status={event.status} />
                    </td>
                    <td>{digits(String(event.pahare))}</td>
                    <td>{digits(String(event.parayan))}</td>
                    <td>{digits(String(event.aarti))}</td>
                  </tr>
                ))}
                {data.event_summary.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="muted center">
                      {t("eventsMgmt.empty")}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title={t("dashboard.recentActivity")}>
          <ul className="activity-list">
            {data.recent_activity.map((entry) => (
              <li key={entry.id}>
                <span className="badge badge--neutral">{entry.actor}</span>
                <span style={{ flex: 1 }}>
                  {entry.action}
                  <div className="tiny muted">{entry.details}</div>
                </span>
                <time>{new Date(entry.created_at).toLocaleString(lang === "mr" ? "mr-IN" : "en-IN")}</time>
              </li>
            ))}
            {data.recent_activity.length === 0 ? <li className="muted">{t("audit.empty")}</li> : null}
          </ul>
        </Card>
      </div>

      <Card title={t("dashboard.upcoming")}>
        {data.upcoming_events.length === 0 ? (
          <p className="muted small mb-0">{t("events.noActive")}</p>
        ) : (
          <div className="grid grid-3">
            {data.upcoming_events.map((event) => (
              <div key={event.id} className="card card--cream card--tight">
                <strong>{lang === "mr" ? event.name_mr : event.name_en}</strong>
                <div className="small muted">
                  {date(event.start_date)} — {date(event.end_date)}
                </div>
                <div className="row small mt-2">
                  <span>🕉️ {digits(String(event.pahare_registered))}</span>
                  <span>📖 {digits(String(event.parayan_count))}</span>
                  <span>🪔 {digits(String(event.aarti_count))}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title={t("dashboard.quickActions")}>
        <div className="row">
          <Link to="/management/devotees" className="btn btn-secondary btn-sm">
            👥 {t("devotees.add")}
          </Link>
          <Link to="/management/events" className="btn btn-secondary btn-sm">
            🗓️ {t("eventsMgmt.create")}
          </Link>
          <Link to="/management/pahare" className="btn btn-secondary btn-sm">
            🕉️ {t("pahareMgmt.addBooking")}
          </Link>
          <Link to="/management/reports" className="btn btn-secondary btn-sm">
            📄 {t("reports.title")}
          </Link>
          <Link to="/management/audit" className="btn btn-secondary btn-sm">
            🕘 {t("audit.title")}
          </Link>
        </div>
        <p className="tiny muted mt-4 mb-0">
          {t("dashboard.archivedDevotees")}: {digits(String(data.archived_devotees))}
        </p>
      </Card>
    </div>
  );
}
