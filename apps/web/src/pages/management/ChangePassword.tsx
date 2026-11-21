import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ApiError, api } from "../../api";
import { useAuth } from "../../auth";
import { useI18n } from "../../i18n";
import { Alert, Button, Card, Field, LoadingBlock, TextInput } from "../../components/ui";

/**
 * Forced first-login password change (also reachable later from Settings).
 * The initial credential issued by the admin works only for this step.
 */
export function ChangePasswordPage() {
  const { t, errorText } = useI18n();
  const { status, user, refresh } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === "loading") {
    return (
      <div className="container page">
        <LoadingBlock />
      </div>
    );
  }
  if (status === "anonymous") {
    return <Navigate to="/management/login" replace />;
  }

  const mismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setError(t("management.passwordsMismatch"));
      return;
    }
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      await api("/api/v1/management/change-password", {
        method: "POST",
        body: { current_password: currentPassword, new_password: newPassword },
      });
      await refresh();
      setMessage(t("management.passwordChanged"));
      navigate("/management", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSubmitting(false);
    }
  };

  const forced = Boolean(user?.must_change_password);

  return (
    <div className="container page" style={{ maxWidth: 520 }}>
      <div className="stack" style={{ marginTop: "1.5rem" }}>
        <div className="center">
          <div className="login-logo-frame">
            <img
              className="login-logo"
              src="/assets/branding/swami-samarth-logo.webp"
              alt="श्री स्वामी समर्थ — अधिकृत लोगो"
              width={236}
              height={419}
            />
          </div>
          <h1 style={{ marginTop: "1rem", marginBottom: "0.25rem" }}>{t("management.newPasswordTitle")}</h1>
          <p className="muted small">{forced ? t("management.newPasswordNote") : t("management.changePassword")}</p>
        </div>

        <Card>
          <form className="stack" onSubmit={submit}>
            <Field label={t("management.currentPassword")} htmlFor="current-password" required>
              <TextInput
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
                required
                autoFocus
              />
            </Field>
            <Field label={t("management.newPassword")} htmlFor="new-password" hint="किमान ८ अक्षरे / at least 8 characters" required>
              <TextInput
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </Field>
            <Field label={t("management.confirmPassword")} htmlFor="confirm-password" required>
              <TextInput
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                required
              />
            </Field>
            {mismatch ? <Alert kind="error">{t("management.passwordsMismatch")}</Alert> : null}
            {error ? <Alert kind="error">{errorText(error)}</Alert> : null}
            {message ? <Alert kind="success">{message}</Alert> : null}
            <Button
              type="submit"
              block
              disabled={submitting || currentPassword.length < 1 || newPassword.length < 8 || newPassword !== confirmPassword}
            >
              {t("management.changePassword")}
            </Button>
            <div className="row-between">
              <span className="tiny muted">{user?.username}</span>
              {!forced ? (
                <Link to="/management" className="tiny">
                  {t("management.dashboard")} →
                </Link>
              ) : null}
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
