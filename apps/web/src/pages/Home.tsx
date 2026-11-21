import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { PublicInfo } from "@shared/types";
import { api } from "../api";
import { useI18n } from "../i18n";
import { Alert, LoadingBlock } from "../components/ui";
import { shareOnWhatsApp } from "../lib/share";

const SERVICES = [
  { to: "/pahare", icon: "🕉️", titleKey: "nav.pahare" as const, textKey: "home.pahareDesc" as const },
  { to: "/parayan", icon: "📖", titleKey: "nav.parayan" as const, textKey: "home.parayanDesc" as const },
  { to: "/aarti", icon: "🪔", titleKey: "nav.aarti" as const, textKey: "home.aartiDesc" as const },
  { to: "/lookup", icon: "🔎", titleKey: "nav.lookup" as const, textKey: "home.lookupDesc" as const },
];

export function HomePage() {
  const { t, lang, date } = useI18n();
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

  const nextEvent = info?.active_events[0];

  return (
    <div className="container page home">
      <section className="home-hero">
        <div className="home-hero__logo">
          <img
            className="home-hero__logo-img"
            src="/assets/branding/swami-samarth-logo.webp"
            alt="श्री स्वामी समर्थ — अधिकृत लोगो"
            width={236}
            height={419}
          />
        </div>
        <div className="home-hero__copy">
          <span className="hero__eyebrow">{t("app.tagline")}</span>
          <h1 className="home-hero__title">{t("app.fullName")}</h1>
          <p className="home-hero__line">{t("home.heroLine")}</p>
          <div className="hero-actions">
            <Link to="/pahare" className="btn btn-primary btn-lg">
              {t("home.getStarted")}
            </Link>
            <Link to="/events" className="btn btn-secondary btn-lg">
              {t("nav.events")}
            </Link>
            <button type="button" className="btn btn-ghost btn-lg" onClick={shareOnWhatsApp}>
              <span aria-hidden="true">📲</span> {t("share.whatsapp")}
            </button>
          </div>
        </div>
      </section>

      {loading ? <LoadingBlock /> : null}
      {error ? <Alert kind="error">{t("errors.network")}</Alert> : null}

      {nextEvent ? (
        <section className="next-event">
          <div className="next-event__date" aria-hidden="true">
            🗓️
          </div>
          <div className="next-event__copy">
            <span className="tiny muted">{t("home.nextEvent")}</span>
            <strong>{lang === "mr" ? nextEvent.name_mr : nextEvent.name_en}</strong>
            <span className="small muted">
              {date(nextEvent.start_date)} — {date(nextEvent.end_date)}
            </span>
          </div>
          <Link to="/events" className="btn btn-secondary btn-sm next-event__action">
            {t("events.viewDetails")} →
          </Link>
        </section>
      ) : null}

      <section id="services" className="home-services">
        <div className="home-services__head">
          <h2>{t("home.services")}</h2>
        </div>
        <div className="service-tiles">
          {SERVICES.map((service) => (
            <Link key={service.to} to={service.to} className="service-tile">
              <span className="service-tile__icon" aria-hidden="true">
                {service.icon}
              </span>
              <span className="service-tile__body">
                <span className="service-tile__title">{t(service.titleKey)}</span>
                <span className="service-tile__text">{t(service.textKey)}</span>
              </span>
              <span className="service-tile__arrow" aria-hidden="true">
                →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {info ? (
        <section className="home-contact">
          <div>
            <h2>{t("home.contact")}</h2>
            <p className="mb-0">{lang === "mr" ? info.center.address_mr : info.center.address_en}</p>
          </div>
          <Link to="/lookup" className="btn btn-secondary btn-sm">
            {t("nav.lookup")} →
          </Link>
        </section>
      ) : null}
    </div>
  );
}
