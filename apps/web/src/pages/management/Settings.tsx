import { useEffect, useState } from "react";
import type { ManagementUser } from "@shared/types";
import { ApiError, api } from "../../api";
import { useAuth } from "../../auth";
import { useI18n } from "../../i18n";
import { Alert, Button, Card, Field, Select, TextInput } from "../../components/ui";

type CenterSettings = {
  center_name_mr: string;
  center_name_en: string;
  contact_phone: string;
  contact_address: string;
};

export function SettingsPage() {
  const { t, errorText } = useI18n();
  const { user, logout } = useAuth();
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

  const [users, setUsers] = useState<ManagementUser[]>([]);
  const [newUser, setNewUser] = useState({ username: "", full_name: "", password: "", role: "manager" });
  const [userError, setUserError] = useState<string | null>(null);

  useEffect(() => {
    api<CenterSettings>("/api/v1/management/settings")
      .then(setSettings)
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));
    if (user?.role === "admin") {
      api<ManagementUser[]>("/api/v1/management/users").then(setUsers).catch(() => setUsers([]));
    }
  }, [user?.role]);

  const saveSettings = async () => {
    setError(null);
    setMessage(null);
    try {
      const updated = await api<CenterSettings>("/api/v1/management/settings", { method: "PUT", body: settings });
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
      setPasswordMessage("पासवर्ड बदलला. कृपया पुन्हा लॉगिन करा.");
      setCurrentPassword("");
      setNewPassword("");
      setTimeout(() => void logout(), 1200);
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const createUser = async () => {
    setUserError(null);
    try {
      const created = await api<ManagementUser>("/api/v1/management/users", { method: "POST", body: newUser });
      setUsers((prev) => [...prev, created]);
      setNewUser({ username: "", full_name: "", password: "", role: "manager" });
    } catch (err) {
      setUserError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  const toggleUser = async (target: ManagementUser) => {
    try {
      const updated = await api<ManagementUser>(`/api/v1/management/users/${target.id}`, {
        method: "PATCH",
        body: { is_active: !target.is_active },
      });
      setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setUserError(err instanceof ApiError ? err.detail : "generic");
    }
  };

  return (
    <div className="stack" style={{ maxWidth: 860 }}>
      <h2 style={{ margin: 0 }}>{t("settings.title")}</h2>

      <Card title={t("settings.title")} hint={loading ? t("common.loading") : undefined}>
        <div className="form-grid">
          <Field label={t("settings.centerNameMr")} htmlFor="set-name-mr">
            <TextInput id="set-name-mr" value={settings.center_name_mr} onChange={(event) => setSettings({ ...settings, center_name_mr: event.target.value })} lang="mr" />
          </Field>
          <Field label={t("settings.centerNameEn")} htmlFor="set-name-en">
            <TextInput id="set-name-en" value={settings.center_name_en} onChange={(event) => setSettings({ ...settings, center_name_en: event.target.value })} />
          </Field>
          <Field label={t("settings.contactPhone")} htmlFor="set-phone">
            <TextInput id="set-phone" value={settings.contact_phone} onChange={(event) => setSettings({ ...settings, contact_phone: event.target.value })} />
          </Field>
          <Field label={t("settings.contactAddress")} htmlFor="set-address">
            <TextInput id="set-address" value={settings.contact_address} onChange={(event) => setSettings({ ...settings, contact_address: event.target.value })} lang="mr" />
          </Field>
        </div>
        {error ? <Alert kind="error">{errorText(error)}</Alert> : null}
        {message ? <Alert kind="success">{message}</Alert> : null}
        <div className="row mt-4">
          <Button onClick={saveSettings}>{t("settings.save")}</Button>
        </div>
      </Card>

      <Card title={t("management.changePassword")} hint={t("management.sessionNote")}>
        <div className="form-grid">
          <Field label={t("management.currentPassword")} htmlFor="cur-pass">
            <TextInput id="cur-pass" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" />
          </Field>
          <Field label={t("management.newPassword")} htmlFor="new-pass" hint="किमान ८ अक्षरे">
            <TextInput id="new-pass" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" />
          </Field>
        </div>
        {passwordError ? <Alert kind="error">{errorText(passwordError)}</Alert> : null}
        {passwordMessage ? <Alert kind="success">{passwordMessage}</Alert> : null}
        <div className="row mt-4">
          <Button variant="secondary" onClick={changePassword} disabled={!currentPassword || newPassword.length < 8}>
            {t("management.changePassword")}
          </Button>
        </div>
      </Card>

      {user?.role === "admin" ? (
        <Card title={t("management.users")}>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("management.username")}</th>
                  <th>{t("common.name")}</th>
                  <th>{t("management.role")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((item) => (
                  <tr key={item.id}>
                    <td>{item.username}</td>
                    <td>{item.full_name}</td>
                    <td>{item.role === "admin" ? t("management.admin") : t("management.manager")}</td>
                    <td>
                      <span className={`badge badge--${item.is_active ? "success" : "neutral"}`}>
                        {item.is_active ? t("status.active") : t("eventsMgmt.deactivate")}
                      </span>
                    </td>
                    <td>
                      <Button variant="ghost" size="sm" onClick={() => toggleUser(item)} disabled={item.id === user.id}>
                        {item.is_active ? t("eventsMgmt.deactivate") : t("eventsMgmt.activate")}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="mt-4" style={{ fontSize: "1rem" }}>
            {t("management.addUser")}
          </h3>
          <div className="form-grid">
            <Field label={t("management.username")} htmlFor="new-username">
              <TextInput id="new-username" value={newUser.username} onChange={(event) => setNewUser({ ...newUser, username: event.target.value })} />
            </Field>
            <Field label={t("common.name")} htmlFor="new-fullname">
              <TextInput id="new-fullname" value={newUser.full_name} onChange={(event) => setNewUser({ ...newUser, full_name: event.target.value })} lang="mr" />
            </Field>
            <Field label={t("management.password")} htmlFor="new-userpass" hint="किमान ८ अक्षरे">
              <TextInput id="new-userpass" type="password" value={newUser.password} onChange={(event) => setNewUser({ ...newUser, password: event.target.value })} />
            </Field>
            <Field label={t("management.role")} htmlFor="new-role">
              <Select id="new-role" value={newUser.role} onChange={(event) => setNewUser({ ...newUser, role: event.target.value })}>
                <option value="manager">{t("management.manager")}</option>
                <option value="admin">{t("management.admin")}</option>
              </Select>
            </Field>
          </div>
          {userError ? <Alert kind="error">{errorText(userError)}</Alert> : null}
          <div className="row mt-4">
            <Button
              variant="secondary"
              onClick={createUser}
              disabled={newUser.username.length < 3 || newUser.full_name.length < 2 || newUser.password.length < 8}
            >
              {t("management.addUser")}
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
