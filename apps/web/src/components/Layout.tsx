import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { BookOpen, Calendar, Clock, Flame, Home, Lock, Menu, Search, X } from "lucide-react";
import { RandomLetterSwap } from "@/components/ui/random-letter-swap";
import { useI18n } from "../i18n";
import { LanguageSwitch } from "./ui";

const NAV = [
  { to: "/", key: "nav.home", icon: Home, end: true },
  { to: "/events", key: "nav.events", icon: Calendar, end: false },
  { to: "/pahare", key: "nav.pahare", icon: Clock, end: false },
  { to: "/parayan", key: "nav.parayan", icon: BookOpen, end: false },
  { to: "/aarti", key: "nav.aarti", icon: Flame, end: false },
  { to: "/lookup", key: "nav.lookup", icon: Search, end: false },
] as const;

// Primary destinations for the phone bottom bar. Everything else stays in the
// header menu so the bar never grows beyond four thumb-friendly items.
const BOTTOM_NAV = [
  { to: "/", key: "nav.home", icon: Home, end: true },
  { to: "/pahare", key: "nav.pahareShort", icon: Clock, end: false },
  { to: "/events", key: "nav.events", icon: Calendar, end: false },
  { to: "/lookup", key: "nav.lookup", icon: Search, end: false },
] as const;

export function PublicLayout() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <div className="public-shell">
      <a href="#main" className="skip-link">
        {t("nav.skipToContent")}
      </a>
      <div className="om-ambient" aria-hidden="true">
        <div className="om-ambient__halo" />
        <svg className="om-ambient__mandala" viewBox="0 0 400 400" fill="none">
          <circle cx="200" cy="200" r="186" stroke="currentColor" strokeWidth="1" strokeDasharray="4 8" />
          <circle cx="200" cy="200" r="154" stroke="currentColor" strokeWidth="1.2" opacity="0.7" />
          <circle cx="200" cy="200" r="120" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 6" opacity="0.6" />
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
            <path
              key={deg}
              d="M200 28 C210 52, 210 72, 200 88 C190 72, 190 52, 200 28 Z"
              stroke="currentColor"
              strokeWidth="0.9"
              opacity="0.45"
              transform={`rotate(${deg} 200 200)`}
            />
          ))}
        </svg>
        <span className="om-ambient__glyph">ॐ</span>
        <span className="om-ambient__corner om-ambient__corner--tl">ॐ</span>
        <span className="om-ambient__corner om-ambient__corner--br">ॐ</span>
      </div>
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
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `site-nav__link ${isActive ? "is-active" : ""}`.trim()}
                >
                  <Icon size={14} className="shrink-0" aria-hidden="true" />
                  <RandomLetterSwap
                    label={t(item.key)}
                    staggerDuration={0.025}
                    transition={{ duration: 0.6, type: "spring" }}
                  />
                </NavLink>
              );
            })}
            <Link to="/management" className="site-nav__link site-nav__link--muted">
              <Lock size={13} className="shrink-0" aria-hidden="true" />
              <RandomLetterSwap
                label={t("nav.management")}
                staggerDuration={0.025}
                transition={{ duration: 0.6, type: "spring" }}
              />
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
              {open ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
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
        {BOTTOM_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `bottom-nav__item ${isActive ? "is-active" : ""}`.trim()}
            >
              <span className="bottom-nav__icon" aria-hidden="true">
                <Icon size={18} />
              </span>
              <span>{t(item.key)}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
