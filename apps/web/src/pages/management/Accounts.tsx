import { useCallback, useEffect, useState } from "react";
import type { ManagementUser, StaffAccountCreated } from "@shared/types";
import { ApiError, api } from "../../api";
import { useAuth } from "../../auth";
import { useI18n } from "../../i18n";
import { Alert, Button, Card, EmptyState, Field, LoadingBlock, TextInput } from "../../components/ui";

type IssuedCredentials = { username: string; password: string; mode: "created" | "reset" };

/**
 * Admin-only staff account management: create, edit, reset, activate and
 * archive management accounts. Temporary passwords are shown once and never
 * read back from the server.
 */
export function AccountsPage() {
  const { t, errorText, date } = useI18n();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [users, setUsers] = useState<ManagementUser[]>([]);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<IssuedCredentials | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);

  const [form, setForm] = useState({ full_name: "", username: "", password: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api<ManagementUser[]>(
        `/api/v1/management/users?include_archived=${includeArchived}`,
      );
      setUsers(rows);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setLoading(false);
    }
  }, [includeArchived]);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  if (!isAdmin) {
    return (
      <div className="stack" style={{ maxWidth: 640 }}>
        <Alert kind="error">{t("management.onlyAdmin")}</Alert>
      </div>
    );
  }

  const createStaff = async () => {
    setSaving(true);
    setError(null);
    try {
      const created = await api<StaffAccountCreated>("/api/v1/management/users", {
        method: "POST",
        body: {
          full_name: form.full_name.trim(),
          username: form.username.trim() || null,
          password: form.password.trim() || null,
        },
      });
      setIssued({
        username: created.user.username,
        password: created.temporary_password,
        mode: "created",
      });
      setCopied(false);
      setForm({ full_name: "", username: "", password: "" });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = async (staff: ManagementUser) => {
    setBusy(staff.id);
    setError(null);
    try {
      const reset = await api<StaffAccountCreated>(
        `/api/v1/management/users/${staff.id}/reset-password`,
        { method: "POST" },
      );
      setIssued({
        username: reset.user.username,
        password: reset.temporary_password,
        mode: "reset",
      });
      setCopied(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setBusy(null);
    }
  };

  const toggleActive = async (staff: ManagementUser) => {
    setBusy(staff.id);
    setError(null);
    try {
      await api<ManagementUser>(`/api/v1/management/users/${staff.id}`, {
        method: "PATCH",
        body: { is_active: !staff.is_active },
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setBusy(null);
    }
  };

  const archive = async (staff: ManagementUser) => {
    setBusy(staff.id);
    setError(null);
    try {
      await api(`/api/v1/management/users/${staff.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setBusy(null);
    }
  };

  const copyCredentials = async () => {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(
        `${t("accounts.loginId")}: ${issued.username}\n${t("management.password")}: ${issued.password}`,
      );
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="stack" style={{ maxWidth: 1000 }}>
      <div>
        <p className="muted small" style={{ marginBottom: 0 }}>
          {t("accounts.subtitle")}
        </p>
      </div>

      {error ? <Alert kind="error">{errorText(error)}</Alert> : null}

      {issued ? (
        <Card title={t("accounts.tempPassword")} hint={t("accounts.tempPasswordNote")}>
          <div className="credential-panel">
            <div>
              <span className="tiny muted">{t("accounts.loginId")}</span>
              <div className="credential-panel__value">{issued.username}</div>
            </div>
            <div>
              <span className="tiny muted">{t("management.password")}</span>
              <div className="credential-panel__value">{issued.password}</div>
            </div>
            <div className="row">
              <Button variant="secondary" size="sm" onClick={() => void copyCredentials()}>
                {copied ? `✓ ${t("accounts.copied")}` : t("accounts.copy")}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setIssued(null)}>
                {t("common.close")}
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      <Card title={t("accounts.addStaff")}>
        <div className="form-grid">
          <Field label={t("accounts.staffName")} htmlFor="staff-name" required>
            <TextInput
              id="staff-name"
              value={form.full_name}
              onChange={(event) => setForm({ ...form, full_name: event.target.value })}
              lang="mr"
              autoComplete="off"
            />
          </Field>
          <Field label={t("accounts.loginId")} htmlFor="staff-username" hint={t("accounts.autoLoginId")}>
            <TextInput
              id="staff-username"
              value={form.username}
              onChange={(event) => setForm({ ...form, username: event.target.value })}
              autoComplete="off"
              placeholder="seva.001"
            />
          </Field>
          <Field
            label={`${t("management.password")} (${t("accounts.optional")})`}
            htmlFor="staff-password"
            hint={t("accounts.passwordHint")}
          >
            <TextInput
              id="staff-password"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              autoComplete="new-password"
            />
          </Field>
        </div>
        <div className="row mt-4">
          <Button
            variant="secondary"
            onClick={() => void createStaff()}
            disabled={saving || form.full_name.trim().length < 2}
          >
            {saving ? t("common.saving") : t("accounts.createStaff")}
          </Button>
        </div>
      </Card>

      <Card title={t("accounts.listTitle")}>
        <label className="row small" style={{ gap: 6 }}>
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(event) => setIncludeArchived(event.target.checked)}
          />
          {t("accounts.includeArchived")}
        </label>
        {loading ? <LoadingBlock /> : null}
        {!loading && users.length === 0 ? <EmptyState title={t("accounts.empty")} /> : null}
        {!loading && users.length > 0 ? (
          <div className="table-wrap">
            <table className="table table--cards">
              <thead>
                <tr>
                  <th>{t("accounts.loginId")}</th>
                  <th>{t("common.name")}</th>
                  <th>{t("management.role")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("accounts.lastLogin")}</th>
                  <th>{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((staff) => (
                  <tr key={staff.id} style={staff.is_archived ? { opacity: 0.6 } : undefined}>
                    <td data-label={t("accounts.loginId")}>{staff.username}</td>
                    <td data-label={t("common.name")}>{staff.full_name}</td>
                    <td data-label={t("management.role")}>{staff.role === "admin" ? t("management.admin") : t("management.manager")}</td>
                    <td data-label={t("common.status")}>
                      <span className={`badge badge--${staff.is_archived ? "neutral" : staff.is_active ? "success" : "danger"}`}>
                        {staff.is_archived
                          ? t("accounts.archived")
                          : staff.is_active
                            ? t("status.active")
                            : t("accounts.inactive")}
                      </span>
                      {staff.must_change_password ? (
                        <div className="tiny muted">{t("accounts.firstLoginPending")}</div>
                      ) : null}
                    </td>
                    <td data-label={t("accounts.lastLogin")} className="small">
                      {staff.last_login_at ? date(staff.last_login_at.slice(0, 10)) : t("accounts.never")}
                    </td>
                    <td className="cell-actions">
                      {staff.role === "admin" ? (
                        <span className="tiny muted">—</span>
                      ) : (
                        <div className="row" style={{ gap: 4, flexWrap: "wrap" }}>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy === staff.id || staff.is_archived}
                            onClick={() => void resetPassword(staff)}
                          >
                            {t("accounts.reset")}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy === staff.id || staff.is_archived}
                            onClick={() => void toggleActive(staff)}
                          >
                            {staff.is_active ? t("accounts.deactivate") : t("accounts.activate")}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy === staff.id || staff.is_archived}
                            onClick={() => void archive(staff)}
                          >
                            {t("accounts.archive")}
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
