import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { PublicInfo } from "@shared/types";
import { api } from "../api";
import { useI18n } from "../i18n";
import { Alert, EmptyState, LoadingBlock } from "../components/ui";

const SERVICES = [
  {
    to: "/pahare",
    icon: "🕉️",
    titleKey: "nav.pahare" as const,
    textKey: "home.pahareDesc" as const,
  },
  {
    to: "/parayan",
    icon: "📖",
    titleKey: "nav.parayan" as const,
    textKey: "home.parayanDesc" as const,
  },
  {
    to: "/aarti",
    icon: "🪔",
    titleKey: "nav.aarti" as const,
    textKey: "home.aartiDesc" as const,
  },
  {
    to: "/lookup",
    icon: "🔎",
    titleKey: "nav.lookup" as const,
    textKey: "home.lookupDesc" as const,
  },
];

export function HomePage() {
  const { t, lang, date, digits } = useI18n();
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api<PublicInfo>("/api/v1/public/info")
      .then((data) => alive && setInfo(data))
      .catch((err) => alive && setError(err.detail ?? "generic"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="container page">
      <section className="hero">
        <div className="hero__inner">
          <div className="hero__logo-frame">
            <img
              className="hero__logo"
              src="/assets/branding/swami-samarth-logo.webp"
              alt="श्री स्वामी समर्थ — अधिकृत लोगो"
              width={236}
              height={419}
            />
          </div>
          <div className="hero__copy">
            <span className="hero__eyebrow">{t("app.tagline")}</span>
            <h1 className="hero__title">
              {t("app.name")}
              <br />
              <span style={{ fontSize: "0.55em", color: "var(--brown-soft)" }}>{t("app.place")}</span>
            </h1>
            <div className="hero__divider" />
            <p className="hero__subtitle">{t("home.intro")}</p>
            <div className="hero-actions">
              <Link to="/pahare" className="btn btn-primary btn-lg">
                🕉️ {t("home.getStarted")}
              </Link>
              <Link to="/events" className="btn btn-secondary btn-lg">
                {t("nav.events")}
              </Link>
            </div>
            <p className="small muted mt-4" style={{ marginBottom: 0 }}>
              ✓ {t("home.trustLine")}
            </p>
          </div>
        </div>
      </section>

      <section className="service-section">
        <div className="service-section__head">
          <h2>{t("home.services")}</h2>
          <span className="muted small">{t("form.privateNote")}</span>
        </div>
        <div className="grid grid-4">
          {SERVICES.map((service) => (
            <Link key={service.to} to={service.to} className="service-card">
              <span className="service-card__icon" aria-hidden="true">
                {service.icon}
              </span>
              <h3 className="service-card__title">{t(service.titleKey)}</h3>
              <p className="service-card__text">{t(service.textKey)}</p>
              <span className="service-card__link">{t("common.open")} →</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="service-section">
        <div className="service-section__head">
          <h2>{t("home.upcomingEvents")}</h2>
          <Link to="/events" className="small">
            {t("home.viewAll")} →
          </Link>
        </div>

        {loading ? <LoadingBlock /> : null}
        {error ? <Alert kind="error">{t("errors.network")}</Alert> : null}
        {!loading && !error && info && info.active_events.length === 0 ? (
          <EmptyState icon="🌼" title={t("home.noEvents")} />
        ) : null}

        <div className="grid grid-2">
          {info?.active_events.map((event) => (
            <article key={event.id} className="card">
              <div className="row-between">
                <h3 style={{ margin: 0 }}>{lang === "mr" ? event.name_mr : event.name_en}</h3>
                <span className="badge badge--success">{t("home.registrationOpen")}</span>
              </div>
              <p className="small muted" style={{ margin: "0.4rem 0" }}>
                {date(event.start_date)} — {date(event.end_date)}
              </p>
              <p style={{ marginBottom: "0.75rem" }}>
                {lang === "mr" ? event.description_mr : event.description_en}
              </p>
              <div className="row small muted">
                <span>
                  🕉️ {t("nav.pahare")}: {digits(String(event.pahare_slot_count))} {t("pahareMgmt.slots")}
                </span>
                <span>
                  📖 {t("nav.parayan")}: {digits(String(event.parayan_count))}
                </span>
                <span>
                  🪔 {t("nav.aarti")}: {digits(String(event.aarti_count))}
                </span>
              </div>
              <div className="row mt-4">
                <Link to="/pahare" className="btn btn-primary btn-sm">
                  {t("home.getStarted")}
                </Link>
                <Link to={`/events`} className="btn btn-ghost btn-sm">
                  {t("events.viewDetails")}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="management-link-card">
        <div>
          <strong>{t("home.managementEntry")}</strong>
          <p className="small muted" style={{ margin: 0 }}>
            {t("home.managementNote")}
          </p>
        </div>
        <Link to="/management" className="btn btn-secondary">
          🔒 {t("nav.management")}
        </Link>
      </section>
    </div>
  );
}
