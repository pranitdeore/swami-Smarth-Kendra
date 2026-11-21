import { useCallback, useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { DashboardData, ManagementUser } from "@swami/shared";
import { ApiError, api, loadToken, saveToken } from "../api";
import { useI18n } from "../i18n";
import { useManagementRealtime } from "../useRealtime";
import { colors, radius, spacing } from "../theme";
import {
  Badge,
  Card,
  ErrorBanner,
  Field,
  Input,
  LoadingBlock,
  PrimaryButton,
  Screen,
  SectionTitle,
} from "../components";
import type { RootStackParamList } from "../navigation";

type LoginProps = NativeStackScreenProps<RootStackParamList, "ManagementLogin">;
type HomeProps = NativeStackScreenProps<RootStackParamList, "ManagementHome">;

function Logo() {
  return (
    <View style={styles.logoFrame}>
      <Image
        source={require("../../assets/branding/swami-samarth-logo.webp")}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="श्री स्वामी समर्थ — अधिकृत लोगो"
      />
    </View>
  );
}

export function ManagementLoginScreen({ navigation }: LoginProps) {
  const { t, errorText } = useI18n();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Reuse an existing valid session instead of asking to sign in again.
  useEffect(() => {
    let active = true;
    void (async () => {
      const token = await loadToken();
      if (!token) {
        if (active) setChecking(false);
        return;
      }
      try {
        await api<ManagementUser>("/api/v1/management/me");
        if (active) navigation.replace("ManagementHome");
      } catch {
        await saveToken(null);
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [navigation]);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const response = await api<{ token: string; user: ManagementUser }>("/api/v1/management/login", {
        method: "POST",
        auth: false,
        body: { username: username.trim(), password },
      });
      await saveToken(response.token);
      navigation.replace("ManagementHome");
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) return <Screen scroll={false}>{<LoadingBlock />}</Screen>;

  return (
    <Screen>
      <View style={styles.loginHeader}>
        <Logo />
        <Text style={styles.title}>{t("management.loginTitle")}</Text>
        <Text style={styles.muted}>{t("management.loginSubtitle")}</Text>
      </View>

      <Card>
        <Field label={t("management.username")}>
          <Input value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
        </Field>
        <Field label={t("management.password")}>
          <Input value={password} onChangeText={setPassword} secureTextEntry={!showPassword} autoCapitalize="none" />
          <Pressable onPress={() => setShowPassword((value) => !value)} accessibilityRole="button">
            <Text style={styles.tiny}>
              {showPassword ? t("management.hidePassword") : t("management.showPassword")}
            </Text>
          </Pressable>
        </Field>
        {error ? <ErrorBanner message={errorText(error)} /> : null}
        <PrimaryButton
          label={submitting ? t("management.signingIn") : t("management.signIn")}
          onPress={submit}
          disabled={submitting || username.length < 1 || password.length < 1}
        />
        <Text style={styles.tiny}>{t("management.sessionNote")}</Text>
      </Card>

      <Pressable onPress={() => navigation.popToTop()} accessibilityRole="button">
        <Text style={styles.link}>← {t("management.backToSite")}</Text>
      </Pressable>
    </Screen>
  );
}

export function ManagementHomeScreen({ navigation }: HomeProps) {
  const { t, lang, date, digits, errorText } = useI18n();
  const [data, setData] = useState<DashboardData | null>(null);
  const [user, setUser] = useState<ManagementUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const me = await api<ManagementUser>("/api/v1/management/me");
      setUser(me);
      if (me.must_change_password) {
        // The admin-issued temporary password must be replaced before anything else.
        setData(null);
        setError(null);
        return;
      }
      const dashboard = await api<DashboardData>("/api/v1/management/dashboard");
      setData(dashboard);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await saveToken(null);
        navigation.replace("ManagementLogin");
        return;
      }
      setError("network");
    } finally {
      setLoading(false);
    }
  }, [navigation]);

  useEffect(() => {
    void load();
  }, [load]);

  const realtime = useManagementRealtime(() => void load(true));
  const liveLabel =
    realtime === "connected"
      ? t("management.connected")
      : realtime === "reconnecting" || realtime === "connecting"
        ? t("management.reconnecting")
        : t("management.offline");
  const liveTone: "success" | "warning" | "danger" =
    realtime === "connected" ? "success" : realtime === "offline" ? "danger" : "warning";

  const logout = async () => {
    try {
      await api("/api/v1/management/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    await saveToken(null);
    navigation.replace("ManagementLogin");
  };

  const changePassword = async () => {
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError("validation.passwordMin");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("management.passwordsMismatch");
      return;
    }
    setChanging(true);
    try {
      await api("/api/v1/management/change-password", {
        method: "POST",
        body: { current_password: currentPassword, new_password: newPassword },
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await load();
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setChanging(false);
    }
  };

  const cancel = async () => {
    await saveToken(null);
    navigation.replace("ManagementLogin");
  };

  if (loading) return <Screen scroll={false}>{<LoadingBlock />}</Screen>;

  if (user?.must_change_password) {
    return (
      <Screen>
        <View style={styles.loginHeader}>
          <Logo />
          <Text style={styles.title}>{t("management.newPasswordTitle")}</Text>
          <Text style={styles.muted}>{t("management.newPasswordNote")}</Text>
          <Text style={styles.muted}>{user.username}</Text>
        </View>
        <Card>
          <Field label={t("management.currentPassword")}>
            <Input value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry />
          </Field>
          <Field label={t("management.newPassword")}>
            <Input value={newPassword} onChangeText={setNewPassword} secureTextEntry />
          </Field>
          <Field label={t("management.confirmPassword")}>
            <Input value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry />
          </Field>
          {passwordError ? (
            <ErrorBanner
              message={
                passwordError === "management.passwordsMismatch"
                  ? t("management.passwordsMismatch")
                  : errorText(passwordError)
              }
            />
          ) : null}
          <PrimaryButton
            label={changing ? t("common.saving") : t("management.changePassword")}
            onPress={changePassword}
            disabled={changing || !currentPassword || newPassword.length < 8}
          />
          <PrimaryButton label={t("nav.logout")} variant="secondary" onPress={cancel} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.loginHeader}>
        <Logo />
        <Text style={styles.title}>{t("management.dashboard")}</Text>
        <Text style={styles.muted}>
          {t("management.welcome")}, {user?.full_name}
        </Text>
        <View style={styles.badgeRow}>
          <Badge label={user?.role === "admin" ? t("management.admin") : t("management.manager")} />
          <Badge label={liveLabel} tone={liveTone} />
        </View>
      </View>

      {error ? <ErrorBanner message={t("errors.network")} onRetry={() => void load()} /> : null}

      {data ? (
        <>
          <View style={styles.stats}>
            {[
              { label: t("dashboard.devotees"), value: data.devotees, icon: "👥" },
              { label: t("dashboard.pahareRegistrations"), value: data.pahare_registrations, icon: "🕉️" },
              { label: t("dashboard.availableSlots"), value: data.pahare_available_slots, icon: "🟢" },
              { label: t("dashboard.parayanRegistrations"), value: data.parayan_registrations, icon: "📖" },
              { label: t("dashboard.aartiRegistrations"), value: data.aarti_registrations, icon: "🪔" },
              { label: t("dashboard.todayRegistrations"), value: data.today_registrations, icon: "✨" },
            ].map((stat) => (
              <View key={stat.label} style={styles.statCard}>
                <Text style={styles.statIcon}>{stat.icon}</Text>
                <Text style={styles.statValue}>{digits(String(stat.value))}</Text>
                <Text style={styles.statLabel}>{stat.label}</Text>
              </View>
            ))}
          </View>

          <Card>
            <SectionTitle>{t("dashboard.upcoming")}</SectionTitle>
            {data.upcoming_events.length === 0 ? (
              <Text style={styles.muted}>{t("events.noActive")}</Text>
            ) : (
              data.upcoming_events.map((event) => (
                <View key={event.id} style={styles.eventRow}>
                  <Text style={styles.eventName}>{lang === "mr" ? event.name_mr : event.name_en}</Text>
                  <Text style={styles.muted}>{date(event.start_date)}</Text>
                </View>
              ))
            )}
          </Card>

          <Card>
            <SectionTitle>{t("dashboard.recentActivity")}</SectionTitle>
            {data.recent_activity.slice(0, 8).map((entry) => (
              <View key={entry.id} style={styles.activityRow}>
                <Text style={styles.activityActor}>{entry.actor}</Text>
                <Text style={styles.activityAction}>{entry.action}</Text>
              </View>
            ))}
            {data.recent_activity.length === 0 ? <Text style={styles.muted}>{t("audit.empty")}</Text> : null}
          </Card>
        </>
      ) : null}

      <PrimaryButton label={t("common.refresh")} variant="secondary" onPress={() => void load()} />
      <PrimaryButton label={t("nav.logout")} variant="danger" onPress={logout} />
      <Text style={styles.tiny}>
        {t("management.sessionNote")} · {t("app.fullName")}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  logoFrame: {
    backgroundColor: "#13100b",
    padding: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.gold,
    alignSelf: "center",
  },
  logo: { width: 66, height: 117, borderRadius: 9 },
  loginHeader: { alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm },
  title: { fontSize: 24, fontWeight: "700", color: colors.brown, textAlign: "center" },
  muted: { color: colors.muted, fontSize: 14, textAlign: "center" },
  tiny: { color: colors.muted, fontSize: 12, textAlign: "center" },
  link: { color: colors.maroon, fontWeight: "600", textAlign: "center", paddingVertical: spacing.md },
  badgeRow: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap", justifyContent: "center" },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  statCard: {
    width: "48%",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 2,
  },
  statIcon: { fontSize: 18 },
  statValue: { fontSize: 24, fontWeight: "700", color: colors.brown },
  statLabel: { fontSize: 12, color: colors.muted },
  eventRow: { gap: 2, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: colors.border },
  eventName: { color: colors.brown, fontWeight: "600" },
  activityRow: { flexDirection: "row", gap: spacing.sm, paddingVertical: 4, alignItems: "center", flexWrap: "wrap" },
  activityActor: { fontSize: 11, color: colors.brownSoft, backgroundColor: colors.cream, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  activityAction: { fontSize: 13, color: colors.ink, flex: 1 },
});
