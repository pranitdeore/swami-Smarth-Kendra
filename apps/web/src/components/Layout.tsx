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

export function PublicLayout() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  return (
    <>
      <header className="site-header">
        <div className="container site-header__inner">
          <Link to="/" className="brand" aria-label={t("app.fullName")}>
            <img
              className="brand__logo"
              src="/assets/branding/swami-samarth-logo.webp"
              alt="श्री स्वामी समर्थ"
              width={26}
              height={46}
            />
            <span className="brand__text">
              <span className="brand__title">{t("app.name")}</span>
              <span className="brand__subtitle">
                {t("app.place")} · {t("app.tagline")}
              </span>
            </span>
          </Link>

          <button
            type="button"
            className="mobile-toggle"
            aria-expanded={open}
            aria-label={t("nav.menu")}
            onClick={() => setOpen((value) => !value)}
          >
            ☰
          </button>

          <nav className={`site-nav ${open ? "is-open" : ""}`.trim()}>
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
            <LanguageSwitch />
            <Link to="/management" className="site-nav__link" title={t("home.managementNote")}>
              🔒 {t("nav.management")}
            </Link>
          </nav>
        </div>
      </header>

      <main id="main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container row-between">
          <div>
            <strong>{t("app.fullName")}</strong>
            <div className="small">{t("home.contact")}: मनमाड, जि. नाशिक · 02550</div>
          </div>
          <div className="small">
            {t("app.tagline")} · {t("home.trustLine")}
          </div>
        </div>
      </footer>
    </>
  );
}
