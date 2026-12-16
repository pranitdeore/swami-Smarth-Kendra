import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { DashboardData } from "@shared/types";
import { ApiError, api } from "../../api";
import { useAuth } from "../../auth";
import { useI18n } from "../../i18n";
import { useRealtime } from "../../realtime";
import { Alert, Card, LinkButton, LoadingBlock } from "../../components/ui";

export function DashboardPage() {
  const { t, lang, date, digits, errorText } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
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
    { label: t("dashboard.todayRegistrations"), value: data.today_registrations, icon: "✨", to: "/management/reports" },
    { label: t("dashboard.availableSlots"), value: data.pahare_available_slots, icon: "🕉️", to: "/management/pahare" },
    { label: t("dashboard.activeEvents"), value: data.active_events, icon: "🗓️", to: "/management/events" },
  ];

  return (
    <div className="stack-lg">
      {error ? <Alert kind="error" onRetry={load}>{errorText(error)}</Alert> : null}

      <div className="grid grid-3">
        {stats.map((stat) => (
          <Link key={stat.label} to={stat.to} className="stat-card">
            <span className="stat-card__icon" aria-hidden="true">
              {stat.icon}
            </span>
            <span className="stat-card__value">{digits(String(stat.value))}</span>
            <span className="stat-card__label">{stat.label}</span>
          </Link>
        ))}
      </div>

      <div className="mgmt-grid">
        <Card title={t("dashboard.upcoming")}>
          {data.upcoming_events.length === 0 ? (
            <p className="muted small mb-0">{t("events.noActive")}</p>
          ) : (
            <div className="stack-sm">
              {data.upcoming_events.map((event) => (
                <div key={event.id} className="upcoming-row">
                  <div>
                    <strong>{lang === "mr" ? event.name_mr : event.name_en}</strong>
                    <div className="tiny muted">
                      {date(event.start_date)} — {date(event.end_date)}
                    </div>
                  </div>
                  <div className="row small muted">
                    <span>🕉️ {digits(String(event.pahare_registered))}</span>
                    <span>📖 {digits(String(event.parayan_count))}</span>
                    <span>🪔 {digits(String(event.aarti_count))}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title={t("dashboard.recentActivity")}>
          <ul className="activity-list">
            {data.recent_activity.slice(0, 6).map((entry) => (
              <li key={entry.id}>
                <span className="badge badge--neutral">{entry.actor}</span>
                <span style={{ flex: 1 }}>
                  {entry.action}
                  {entry.details ? <div className="tiny muted">{entry.details}</div> : null}
                </span>
                <time>{new Date(entry.created_at).toLocaleString(lang === "mr" ? "mr-IN" : "en-IN")}</time>
              </li>
            ))}
            {data.recent_activity.length === 0 ? <li className="muted">{t("audit.empty")}</li> : null}
          </ul>
        </Card>
      </div>

      <Card title={t("dashboard.quickActions")}>
        <div className="quick-actions">
          <LinkButton to="/management/devotees" variant="secondary" size="sm">
            👥 {t("devotees.add")}
          </LinkButton>
          {isAdmin ? (
            <LinkButton to="/management/events" variant="secondary" size="sm">
              🗓️ {t("eventsMgmt.create")}
            </LinkButton>
          ) : null}
          <LinkButton to="/management/pahare" variant="secondary" size="sm">
            🕉️ {t("pahareMgmt.addBooking")}
          </LinkButton>
          <LinkButton to="/management/reports" variant="secondary" size="sm">
            📄 {t("reports.title")}
          </LinkButton>
        </div>
      </Card>
    </div>
  );
}
