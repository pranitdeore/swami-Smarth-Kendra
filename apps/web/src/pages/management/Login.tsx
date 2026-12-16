import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../../api";
import { useAuth } from "../../auth";
import { useI18n } from "../../i18n";
import { Alert, Button, Field, LinkButton, TextInput } from "../../components/ui";

export function ManagementLoginPage() {
  const { t, errorText } = useI18n();
  const { status, user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === "authenticated") {
    return <Navigate to={user?.must_change_password ? "/management/change-password" : "/management"} replace />;
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const signedIn = await login(username.trim(), password);
      // Admin and management use the same login; the role decides the workspace
      // and a pending first-login password must be set before anything else.
      if (signedIn.must_change_password) {
        navigate("/management/change-password", { replace: true });
        return;
      }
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
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowPassword((value) => !value)}
              aria-pressed={showPassword}
              style={{ marginTop: "0.4rem" }}
            >
              {showPassword ? t("management.hidePassword") : t("management.showPassword")}
            </Button>
          </Field>
          {error ? <Alert kind="error">{errorText(error)}</Alert> : null}
          <Button type="submit" disabled={submitting} block>
            {submitting ? t("management.signingIn") : t("management.signIn")}
          </Button>
          <p className="tiny muted center mb-0">{t("management.sessionNote")}</p>
        </form>

        <LinkButton to="/" variant="ghost">
          {t("management.backToSite")}
        </LinkButton>
      </div>
    </div>
  );
}
