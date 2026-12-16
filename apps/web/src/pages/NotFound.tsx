import { useI18n } from "../i18n";
import { LinkButton } from "../components/ui";

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="container page center">
      <div className="empty-state" style={{ maxWidth: 520, margin: "3rem auto" }}>
        <span className="empty-state__icon">🪔</span>
        <h1 style={{ fontSize: "1.6rem" }}>{t("errors.not_found")}</h1>
        <p className="muted">{t("app.fullName")}</p>
        <LinkButton to="/" className="mt-4">
          {t("form.goHome")}
        </LinkButton>
      </div>
    </div>
  );
}
