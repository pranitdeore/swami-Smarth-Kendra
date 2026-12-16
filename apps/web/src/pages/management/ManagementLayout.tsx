import { useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../auth";
import { useI18n } from "../../i18n";
import { Button, LanguageSwitch, LinkButton, LoadingBlock } from "../../components/ui";
import { RealtimeProvider, useRealtime } from "../../realtime";

// Exactly three user types exist: admin, management staff and public devotees.
// Admin-only entries are hidden from management; the API enforces the same rules.
const LINKS = [
  { to: "/management", key: "management.dashboard", icon: "📊", end: true, adminOnly: false },
  { to: "/management/devotees", key: "management.devotees", icon: "👥", end: false, adminOnly: false },
  { to: "/management/events", key: "management.events", icon: "🗓️", end: false, adminOnly: false },
  { to: "/management/pahare", key: "management.pahare", icon: "🕉️", end: false, adminOnly: false },
  { to: "/management/parayan", key: "management.parayan", icon: "📖", end: false, adminOnly: false },
  { to: "/management/aarti", key: "management.aarti", icon: "🪔", end: false, adminOnly: false },
  { to: "/management/reports", key: "management.reports", icon: "📄", end: false, adminOnly: false },
  { to: "/management/accounts", key: "management.accounts", icon: "🔑", end: false, adminOnly: true },
  { to: "/management/audit", key: "management.audit", icon: "🕘", end: false, adminOnly: true },
  { to: "/management/settings", key: "management.settings", icon: "⚙️", end: false, adminOnly: false },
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
      <span className="connection-pill__label">{label}</span>
    </span>
  );
}

function Shell() {
  const { t } = useI18n();
  const { user, logout } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = user?.role === "admin";
  const current =
    [...LINKS]
      .filter((link) => (link.end ? location.pathname === link.to : location.pathname.startsWith(link.to)))
      .sort((a, b) => b.to.length - a.to.length)[0] ?? LINKS[0];

  return (
    <div className="mgmt-shell">
      <aside className={`mgmt-sidebar ${menuOpen ? "is-open" : ""}`.trim()}>
        <div className="mgmt-sidebar__head">
          <Link to="/" className="brand">
            <img
              className="brand__logo"
              src="/assets/branding/swami-samarth-logo.webp"
              alt="श्री स्वामी समर्थ"
              width={26}
              height={46}
            />
            <span className="brand__text">
              <span className="brand__title">{t("app.name")}</span>
              <span className="brand__subtitle">{t("management.dashboard")}</span>
            </span>
          </Link>
          <button
            type="button"
            className="mgmt-sidebar__close"
            aria-label={t("common.close")}
            onClick={() => setMenuOpen(false)}
          >
            ✕
          </button>
        </div>

        <nav className="mgmt-nav">
          {LINKS.filter((link) => !link.adminOnly || isAdmin).map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => `mgmt-nav-link ${isActive ? "is-active" : ""}`.trim()}
            >
              <span aria-hidden="true">{link.icon}</span> {t(link.key)}
            </NavLink>
          ))}
        </nav>

        <div className="mgmt-sidebar__foot">
          <LanguageSwitch />
          <LinkButton to="/" variant="secondary" size="sm">
            {t("management.backToSite")}
          </LinkButton>
          <Button type="button" variant="ghost" size="sm" onClick={() => void logout()}>
            {t("nav.logout")}
          </Button>
        </div>
      </aside>

      {menuOpen ? (
        <button
          type="button"
          className="mgmt-backdrop"
          aria-label={t("common.close")}
          onClick={() => setMenuOpen(false)}
        />
      ) : null}

      <div className="mgmt-main">
        <div className="mgmt-topbar">
          <button
            type="button"
            className="mgmt-menu-button"
            aria-expanded={menuOpen}
            aria-label={t("nav.menu")}
            onClick={() => setMenuOpen(true)}
          >
            ☰
          </button>
          <div className="mgmt-topbar__title">
            <h1>{t(current.key)}</h1>
            <p>
              {t("management.welcome")}, {user?.full_name}
            </p>
          </div>
          <div className="mgmt-topbar__tools">
            <ConnectionPill />
            <span className="badge badge--neutral topbar-role">
              {isAdmin ? t("management.admin") : t("management.manager")}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="topbar-logout"
              onClick={() => void logout()}
              title={location.pathname}
            >
              {t("nav.logout")}
            </Button>
          </div>
        </div>
        <Outlet />
      </div>
    </div>
  );
}

export function ManagementLayout() {
  const { status, user } = useAuth();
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
  // First sign-in with an issued temporary password: nothing else is reachable.
  if (user?.must_change_password) {
    return <Navigate to="/management/change-password" replace />;
  }
  return (
    <RealtimeProvider>
      <Shell />
    </RealtimeProvider>
  );
}
