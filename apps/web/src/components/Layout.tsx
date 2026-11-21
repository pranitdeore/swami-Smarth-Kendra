import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useI18n } from "../i18n";
import { LanguageSwitch } from "./ui";

const NAV = [
  { to: "/", key: "nav.home", end: true },
  { to: "/events", key: "nav.events", end: false },
  { to: "/pahare", key: "nav.pahare", end: false },
  { to: "/parayan", key: "nav.parayan", end: false },
  { to: "/aarti", key: "nav.aarti", end: false },
  { to: "/lookup", key: "nav.lookup", end: false },
] as const;

// Primary destinations for the phone bottom bar. Everything else stays in the
// header menu so the bar never grows beyond four thumb-friendly items.
const BOTTOM_NAV = [
  { to: "/", key: "nav.home", icon: "🏠", end: true },
  { to: "/pahare", key: "nav.pahareShort", icon: "🕉️", end: false },
  { to: "/events", key: "nav.events", icon: "🗓️", end: false },
  { to: "/lookup", key: "nav.lookup", icon: "🔎", end: false },
] as const;

export function PublicLayout() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  return (
    <div className="public-shell">
      <header className="site-header">
        <div className="container site-header__inner">
          <Link to="/" className="brand" aria-label={t("app.fullName")}>
            <img
              className="brand__logo"
              src="/assets/branding/swami-samarth-logo.webp"
              alt="श्री स्वामी समर्थ"
              width={30}
              height={53}
            />
            <span className="brand__text">
              <span className="brand__title">{t("app.name")}</span>
              <span className="brand__subtitle">{t("app.place")}</span>
            </span>
          </Link>

          <nav className={`site-nav ${open ? "is-open" : ""}`.trim()} aria-label={t("nav.menu")}>
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `site-nav__link ${isActive ? "is-active" : ""}`.trim()}
              >
                {t(item.key)}
              </NavLink>
            ))}
            <Link to="/management" className="site-nav__link site-nav__link--muted">
              🔒 {t("nav.management")}
            </Link>
          </nav>

          <div className="site-header__tools">
            <LanguageSwitch />
            <button
              type="button"
              className="mobile-toggle"
              aria-expanded={open}
              aria-label={t("nav.menu")}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? "✕" : "☰"}
            </button>
          </div>
        </div>
      </header>

      <main id="main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <div>
            <strong>{t("app.fullName")}</strong>
            <div className="tiny">मनमाड, जि. नाशिक · 02550</div>
          </div>
          <div className="site-footer__meta">
            <span className="tiny">॥ श्री स्वामी समर्थ ॥</span>
            <Link to="/management" className="site-footer__login">
              {t("nav.management")}
            </Link>
          </div>
        </div>
      </footer>

      <nav className="bottom-nav" aria-label={t("nav.menu")}>
        {BOTTOM_NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `bottom-nav__item ${isActive ? "is-active" : ""}`.trim()}
          >
            <span className="bottom-nav__icon" aria-hidden="true">
              {item.icon}
            </span>
            <span>{t(item.key)}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
