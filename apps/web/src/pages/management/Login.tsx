import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../../api";
import { useAuth } from "../../auth";
import { useI18n } from "../../i18n";
import { Alert, Button, Field, TextInput } from "../../components/ui";

export function ManagementLoginPage() {
  const { t, errorText } = useI18n();
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === "authenticated") {
    return <Navigate to="/management" replace />;
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(username.trim(), password);
      const target = (location.state as { from?: string } | null)?.from ?? "/management";
      navigate(target, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container page" style={{ maxWidth: 480 }}>
      <div className="stack" style={{ marginTop: "2rem" }}>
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
          <h1 style={{ marginTop: "1rem", marginBottom: "0.2rem" }}>{t("management.loginTitle")}</h1>
          <p className="muted small">{t("management.loginSubtitle")}</p>
        </div>

        <form className="card stack" onSubmit={submit}>
          <Field label={t("management.username")} htmlFor="username" required>
            <TextInput
              id="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              required
              autoFocus
            />
          </Field>
          <Field label={t("management.password")} htmlFor="password" required>
            <TextInput
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          {error ? <Alert kind="error">{errorText(error)}</Alert> : null}
          <Button type="submit" disabled={submitting} block>
            {submitting ? t("management.signingIn") : t("management.signIn")}
          </Button>
          <p className="tiny muted center mb-0">{t("management.sessionNote")}</p>
        </form>

        <Link to="/" className="btn btn-ghost">
          ← {t("management.backToSite")}
        </Link>
      </div>
    </div>
  );
}
