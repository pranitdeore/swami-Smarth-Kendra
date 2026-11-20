import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../auth";
import { useI18n } from "../../i18n";
import { LanguageSwitch, LoadingBlock } from "../../components/ui";
import { RealtimeProvider, useRealtime } from "../../realtime";

const LINKS = [
  { to: "/management", key: "management.dashboard", icon: "📊", end: true },
  { to: "/management/devotees", key: "management.devotees", icon: "👥", end: false },
  { to: "/management/events", key: "management.events", icon: "🗓️", end: false },
  { to: "/management/pahare", key: "management.pahare", icon: "🕉️", end: false },
  { to: "/management/parayan", key: "management.parayan", icon: "📖", end: false },
  { to: "/management/aarti", key: "management.aarti", icon: "🪔", end: false },
  { to: "/management/reports", key: "management.reports", icon: "📄", end: false },
  { to: "/management/audit", key: "management.audit", icon: "🕘", end: false },
  { to: "/management/settings", key: "management.settings", icon: "⚙️", end: false },
] as const;

function ConnectionPill() {
  const { status } = useRealtime();
  const { t } = useI18n();
  const label =
    status === "connected"
      ? t("management.connected")
      : status === "connecting"
        ? t("management.reconnecting")
        : t("management.offline");
  return (
    <span className="connection-pill" title={label}>
      <span className={`connection-dot ${status === "connected" ? "" : "is-off"}`.trim()} />
      {label}
    </span>
  );
}

function Shell() {
  const { t } = useI18n();
  const { user, logout } = useAuth();
  const location = useLocation();

  return (
    <div className="mgmt-shell">
      <aside className="mgmt-sidebar">
        <Link to="/" className="brand">
          <img
            className="brand__logo"
            src="/assets/branding/swami-samarth-logo.webp"
            alt="श्री स्वामी समर्थ"
            width={30}
            height={52}
          />
          <span className="brand__text">
            <span className="brand__title">{t("app.name")}</span>
            <span className="brand__subtitle">{t("management.dashboard")}</span>
          </span>
        </Link>
        <span className="mgmt-sidebar__section">{t("management.dashboard")}</span>
        {LINKS.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            className={({ isActive }) => `mgmt-nav-link ${isActive ? "is-active" : ""}`.trim()}
          >
            <span aria-hidden="true">{link.icon}</span> {t(link.key)}
          </NavLink>
        ))}
        <div style={{ marginTop: "auto", paddingTop: "1rem" }} className="stack-sm">
          <LanguageSwitch />
          <Link to="/" className="btn btn-secondary btn-sm">
            ↗ {t("management.backToSite")}
          </Link>
        </div>
      </aside>

      <div className="mgmt-main">
        <div className="mgmt-topbar">
          <div className="mgmt-topbar__title">
            <h1>{t("management.dashboard")}</h1>
            <p>
              {t("management.welcome")}, {user?.full_name}
            </p>
          </div>
          <div className="row">
            <ConnectionPill />
            <span className="badge badge--neutral">
              {user?.role === "admin" ? t("management.admin") : t("management.manager")}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void logout()}
              title={location.pathname}
            >
              {t("nav.logout")}
            </button>
          </div>
        </div>
        <Outlet />
      </div>
    </div>
  );
}

export function ManagementLayout() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return (
      <div className="container page">
        <LoadingBlock />
      </div>
    );
  }
  if (status === "anonymous") {
    return <Navigate to="/management/login" replace state={{ from: location.pathname }} />;
  }
  return (
    <RealtimeProvider>
      <Shell />
    </RealtimeProvider>
  );
}
