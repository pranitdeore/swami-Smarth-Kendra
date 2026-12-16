import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { PublicInfo } from "@shared/types";
import { api } from "../api";
import { useI18n } from "../i18n";
import { Alert, Button, LinkButton, LoadingBlock } from "../components/ui";
import AnimatedTextCycle from "@/components/ui/animated-text-cycle";
import { InteractiveHoverButton } from "@/components/ui/interactive-hover-button";
import { SevaStageshow } from "../components/SevaStageshow";
import { shareOnWhatsApp } from "../lib/share";

const SERVICES = [
  { to: "/pahare", icon: "🕉️", titleKey: "nav.pahare" as const, textKey: "home.pahareDesc" as const },
  { to: "/parayan", icon: "📖", titleKey: "nav.parayan" as const, textKey: "home.parayanDesc" as const },
  { to: "/aarti", icon: "🪔", titleKey: "nav.aarti" as const, textKey: "home.aartiDesc" as const },
  { to: "/lookup", icon: "🔎", titleKey: "nav.lookup" as const, textKey: "home.lookupDesc" as const },
];

const SWAMI_NAMES = [
  "home.naamName1",
  "home.naamName2",
  "home.naamName3",
  "home.naamName4",
  "home.naamName5",
  "home.naamName6",
] as const;

const JAP_STORAGE_KEY = "ssm_naam_jap";

function readJapCount(): number {
  try {
    const raw = Number(localStorage.getItem(JAP_STORAGE_KEY));
    return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0;
  } catch {
    return 0;
  }
}

export function HomePage() {
  const { t, lang, date, digits } = useI18n();
  const navigate = useNavigate();
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [japCount, setJapCount] = useState<number>(readJapCount);
  const [japPulse, setJapPulse] = useState(false);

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

  function offerNaamJap() {
    setJapCount((prev) => {
      const next = prev + 1;
      try {
        localStorage.setItem(JAP_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage restrictions in private browsing.
      }
      return next;
    });
    setJapPulse(true);
    window.setTimeout(() => setJapPulse(false), 320);
  }

  const nextEvent = info?.active_events[0];
  const malaProgress = japCount % 108 === 0 && japCount > 0 ? 108 : japCount % 108;
  const swamiNames = SWAMI_NAMES.map((key) => t(key));

  return (
    <div className="container page home">
      <section className="home-hero">
        <div className="home-hero__logo-wrap">
          <div className="home-hero__logo-aura" aria-hidden="true" />
          <div className="home-hero__logo">
            <img
              className="home-hero__logo-img"
              src="/assets/branding/swami-samarth-logo.webp"
              alt="श्री स्वामी समर्थ — अधिकृत लोगो"
              width={236}
              height={419}
            />
          </div>
        </div>
        <div className="home-hero__copy">
          <span className="hero__eyebrow">
            <span aria-hidden="true">ॐ</span> {t("home.swamiMantra")}
          </span>
          <h1 className="home-hero__title">{t("app.fullName")}</h1>
          <p className="home-hero__abhay">“{t("home.swamiAssurance")}”</p>
          <p className="home-hero__line">{t("home.heroLine")}</p>
          <div className="hero-actions">
            <InteractiveHoverButton
              type="button"
              text={t("home.getStarted")}
              onClick={() => navigate("/pahare")}
              className="w-auto min-w-44 px-7 py-2.5 text-base border-[var(--saffron)] text-[var(--brown)] shadow-sm"
            />
            <LinkButton to="/events" variant="secondary" size="lg">
              {t("nav.events")}
            </LinkButton>
            <Button type="button" variant="ghost" size="lg" onClick={shareOnWhatsApp}>
              <span aria-hidden="true">📲</span> {t("share.whatsapp")}
            </Button>
          </div>
        </div>
      </section>

      <section className="swami-darshan" aria-labelledby="swami-naam-title">
        <div className="swami-darshan__head">
          <div>
            <span className="swami-darshan__om" aria-hidden="true">ॐ</span>
            <h2 id="swami-naam-title">
              <AnimatedTextCycle
                key={lang}
                words={swamiNames}
                interval={2800}
                className="swami-naam-cycle"
              />{" "}
              {t("home.naamSuffix")}
            </h2>
            <p className="small muted mb-0">{t("home.naamSectionSub")}</p>
          </div>
          <blockquote className="swami-darshan__quote">“{t("home.swamiQuote")}”</blockquote>
        </div>

        <div className="swami-names" aria-label={t("home.naamSectionTitle")}>
          {SWAMI_NAMES.map((key) => (
            <span key={key} className="swami-name-pill">
              <span aria-hidden="true">✦</span> {t(key)}
            </span>
          ))}
        </div>

        <div className="swami-jap">
          <Button
            type="button"
            className={`swami-jap__btn ${japPulse ? "is-pulsing" : ""}`.trim()}
            onClick={offerNaamJap}
          >
            {t("home.naamButton")}
          </Button>
          <div className="swami-jap__meter">
            <div className="swami-jap__stats">
              <span className="small strong">{t("home.naamCountLabel")}: {digits(String(japCount))}</span>
              <span className="tiny muted">({digits(String(malaProgress))} / {digits("108")})</span>
            </div>
            <div className="swami-jap__bar" aria-hidden="true">
              <span style={{ width: `${(malaProgress / 108) * 100}%` }} />
            </div>
            <span className="tiny muted">{t("home.naamMalaHint")}</span>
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
          <LinkButton to="/events" variant="secondary" size="sm" className="next-event__action">
            {t("events.viewDetails")}
          </LinkButton>
        </section>
      ) : null}

      <section id="services" className="home-services">
        <div className="home-services__head">
          <h2>{t("home.services")}</h2>
          <div className="quick-steps" aria-label={t("home.services")}>
            <span>{t("home.step1")}</span>
            <span>{t("home.step2")}</span>
            <span>{t("home.step3")}</span>
          </div>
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

      <section className="home-preview" aria-labelledby="home-preview-title">
        <div className="home-preview__head">
          <h2 id="home-preview-title">{t("home.previewTitle")}</h2>
          <p className="small muted mb-0">{t("home.previewSubtitle")}</p>
        </div>
        <div className="home-preview__stage">
          <SevaStageshow key={lang} />
        </div>
      </section>

      {info ? (
        <section className="home-contact">
          <div>
            <h2>{t("home.contact")}</h2>
            <p className="mb-0">{lang === "mr" ? info.center.address_mr : info.center.address_en}</p>
          </div>
          <LinkButton to="/lookup" variant="secondary" size="sm">
            {t("nav.lookup")}
          </LinkButton>
        </section>
      ) : null}
    </div>
  );
}
