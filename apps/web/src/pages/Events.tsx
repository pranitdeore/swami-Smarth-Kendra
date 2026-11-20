import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import { EmptyState, LoadingBlock } from "../components/ui";
import { usePublicInfo } from "../lib/hooks";

export function EventsPage() {
  const { t, lang, date, digits } = useI18n();
  const { events, loading, info } = usePublicInfo();

  return (
    <div className="container page">
      <div className="page-hero">
        <h1>{t("events.title")}</h1>
        <p>{t("events.subtitle")}</p>
      </div>

      {loading ? <LoadingBlock /> : null}
      {!loading && events.length === 0 ? <EmptyState icon="🌼" title={t("events.noActive")} /> : null}

      <div className="stack-lg">
        {events.map((event) => (
          <article key={event.id} className="card">
            <div className="row-between">
              <div>
                <h2 style={{ marginBottom: "0.2rem" }}>{lang === "mr" ? event.name_mr : event.name_en}</h2>
                <p className="small muted" style={{ margin: 0 }}>
                  {date(event.start_date)} — {date(event.end_date)}
                </p>
              </div>
              <span className="badge badge--success">{t("status.active")}</span>
            </div>
            <p style={{ marginTop: "0.9rem" }}>{lang === "mr" ? event.description_mr : event.description_en}</p>
            <div className="row" style={{ gap: "1.5rem" }}>
              <span className="small">
                🕉️ {t("nav.pahare")}: <strong>{digits(String(event.pahare_slot_count))}</strong> {t("pahareMgmt.slots")}
              </span>
              <span className="small">
                📖 {t("nav.parayan")}: <strong>{digits(String(event.parayan_count))}</strong>
              </span>
              <span className="small">
                🪔 {t("nav.aarti")}: <strong>{digits(String(event.aarti_count))}</strong>
              </span>
            </div>
            <div className="row mt-4">
              {event.pahare_enabled ? (
                <Link to="/pahare" className="btn btn-primary btn-sm">
                  {t("pahare.seva")}
                </Link>
              ) : null}
              {event.parayan_enabled ? (
                <Link to="/parayan" className="btn btn-secondary btn-sm">
                  {t("parayan.title")}
                </Link>
              ) : null}
              {event.aarti_enabled ? (
                <Link to="/aarti" className="btn btn-secondary btn-sm">
                  {t("aarti.title")}
                </Link>
              ) : null}
            </div>
          </article>
        ))}
      </div>

      {info ? (
        <div className="card card--cream mt-6">
          <h3 style={{ marginTop: 0 }}>{t("home.contact")}</h3>
          <p className="mb-0">{lang === "mr" ? info.center.address_mr : info.center.address_en}</p>
        </div>
      ) : null}
    </div>
  );
}
