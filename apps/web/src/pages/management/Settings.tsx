import { useEffect, useState } from "react";
import { ApiError, api } from "../../api";
import { useAuth } from "../../auth";
import { useI18n } from "../../i18n";
import { Alert, Button, Card, Field, TextInput } from "../../components/ui";

type CenterSettings = {
  center_name_mr: string;
  center_name_en: string;
  contact_phone: string;
  contact_address: string;
};

export function SettingsPage() {
  const { t, errorText } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [settings, setSettings] = useState<CenterSettings>({
    center_name_mr: "",
    center_name_en: "",
    contact_phone: "",
    contact_address: "",
  });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    api<CenterSettings>("/api/v1/management/settings")
      .then(setSettings)
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));
  }, []);

  const saveSettings = async () => {
    setError(null);
    setMessage(null);
    try {
      const updated = await api<CenterSettings>("/api/v1/management/settings", {
        method: "PUT",
        body: settings,
      });
      setSettings(updated);
      setMessage(t("settings.saved"));
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const changePassword = async () => {
    setPasswordError(null);
    setPasswordMessage(null);
    try {
      await api("/api/v1/management/change-password", {
        method: "POST",
        body: { current_password: currentPassword, new_password: newPassword },
      });
      setPasswordMessage(t("management.passwordChanged"));
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  return (
    <div className="stack" style={{ maxWidth: 860 }}>
      <div>
        <h2 style={{ margin: 0 }}>{t("settings.title")}</h2>
        <p className="muted small" style={{ marginBottom: 0 }}>
          {isAdmin ? t("management.admin") : t("management.manager")} · {user?.username}
        </p>
      </div>

      <Card
        title={t("settings.title")}
        hint={loading ? t("common.loading") : isAdmin ? undefined : t("management.onlyAdmin")}
      >
        <div className="form-grid">
          <Field label={t("settings.centerNameMr")} htmlFor="set-name-mr">
            <TextInput
              id="set-name-mr"
              value={settings.center_name_mr}
              onChange={(event) => setSettings({ ...settings, center_name_mr: event.target.value })}
              lang="mr"
              readOnly={!isAdmin}
            />
          </Field>
          <Field label={t("settings.centerNameEn")} htmlFor="set-name-en">
            <TextInput
              id="set-name-en"
              value={settings.center_name_en}
              onChange={(event) => setSettings({ ...settings, center_name_en: event.target.value })}
              readOnly={!isAdmin}
            />
          </Field>
          <Field label={t("settings.contactPhone")} htmlFor="set-phone">
            <TextInput
              id="set-phone"
              value={settings.contact_phone}
              onChange={(event) => setSettings({ ...settings, contact_phone: event.target.value })}
              readOnly={!isAdmin}
            />
          </Field>
          <Field label={t("settings.contactAddress")} htmlFor="set-address">
            <TextInput
              id="set-address"
              value={settings.contact_address}
              onChange={(event) => setSettings({ ...settings, contact_address: event.target.value })}
              lang="mr"
              readOnly={!isAdmin}
            />
          </Field>
        </div>
        {error ? <Alert kind="error">{errorText(error)}</Alert> : null}
        {message ? <Alert kind="success">{message}</Alert> : null}
        {isAdmin ? (
          <div className="row mt-4">
            <Button onClick={() => void saveSettings()}>{t("settings.save")}</Button>
          </div>
        ) : null}
      </Card>

      <Card title={t("management.changePassword")} hint={t("management.sessionNote")}>
        <div className="form-grid">
          <Field label={t("management.currentPassword")} htmlFor="cur-pass">
            <TextInput
              id="cur-pass"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
            />
          </Field>
          <Field label={t("management.newPassword")} htmlFor="new-pass" hint="किमान ८ अक्षरे">
            <TextInput
              id="new-pass"
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
            />
          </Field>
        </div>
        {passwordError ? <Alert kind="error">{errorText(passwordError)}</Alert> : null}
        {passwordMessage ? <Alert kind="success">{passwordMessage}</Alert> : null}
        <div className="row mt-4">
          <Button
            variant="secondary"
            onClick={() => void changePassword()}
            disabled={!currentPassword || newPassword.length < 8}
          >
            {t("management.changePassword")}
          </Button>
        </div>
      </Card>
    </div>
  );
}
