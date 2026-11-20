import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { TextInputProps } from "react-native";
import { colors, radius, shadow, spacing } from "./theme";
import { useI18n } from "./i18n";

export function Screen({
  children,
  title,
  subtitle,
  scroll = true,
}: {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  scroll?: boolean;
}) {
  const body = (
    <View style={styles.screenInner}>
      {title ? <Text style={styles.h1}>{title}</Text> : null}
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      {children}
    </View>
  );
  if (!scroll) return <View style={styles.screen}>{body}</View>;
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingBottom: spacing.xxl * 2 }}
      keyboardShouldPersistTaps="handled"
    >
      {body}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={styles.h2}>{children}</Text>;
}

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
      {!error && hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export function Input(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor="#a89882"
      {...props}
      style={[styles.input, props.style, props.multiline ? styles.inputMultiline : null]}
    />
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  variant = "primary",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  const style =
    variant === "primary"
      ? styles.btnPrimary
      : variant === "danger"
        ? styles.btnDanger
        : variant === "ghost"
          ? styles.btnGhost
          : styles.btnSecondary;
  const textStyle = variant === "primary" ? styles.btnPrimaryText : styles.btnText;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.btn, style, (disabled || pressed) && { opacity: disabled ? 0.5 : 0.85 }]}
    >
      <Text style={textStyle}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label, tone = "info" }: { label: string; tone?: "info" | "success" | "danger" | "neutral" | "warning" }) {
  const map = {
    info: { bg: colors.saffronSoft, fg: colors.saffronDeep },
    success: { bg: colors.successSoft, fg: colors.success },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    neutral: { bg: colors.cream, fg: colors.brownSoft },
  } as const;
  const toneStyle = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: toneStyle.bg }]}>
      <Text style={[styles.badgeText, { color: toneStyle.fg }]}>{label}</Text>
    </View>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <View style={styles.errorBanner}>
      <Text style={styles.errorText}>{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button">
          <Text style={styles.retry}>{t("common.retry")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function LoadingBlock({ text }: { text?: string }) {
  const { t } = useI18n();
  return (
    <View style={styles.loading}>
      <Image
        source={require("../assets/branding/swami-samarth-logo.webp")}
        style={styles.loadingLogo}
        resizeMode="contain"
        accessibilityLabel="श्री स्वामी समर्थ"
      />
      <ActivityIndicator color={colors.saffron} size="large" />
      <Text style={styles.muted}>{text ?? t("common.loading")}</Text>
    </View>
  );
}

export function EmptyBlock({ title, text }: { title: string; text?: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyIcon}>🪔</Text>
      <Text style={styles.emptyTitle}>{title}</Text>
      {text ? <Text style={styles.muted}>{text}</Text> : null}
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function Divider() {
  return <View style={styles.divider} />;
}

export function StepBar({ current, labels }: { current: number; labels: string[] }) {
  return (
    <View style={styles.stepBar}>
      {labels.map((label, index) => (
        <View key={label} style={styles.stepItem}>
          <View style={[styles.stepDot, index <= current ? styles.stepDotActive : null]}>
            <Text style={[styles.stepNum, index <= current ? styles.stepNumActive : null]}>
              {index < current ? "✓" : index + 1}
            </Text>
          </View>
          <Text style={styles.stepLabel}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  screenInner: { padding: spacing.lg, gap: spacing.md },
  h1: { fontSize: 26, fontWeight: "700", color: colors.brown, marginTop: spacing.sm },
  h2: { fontSize: 19, fontWeight: "600", color: colors.brown },
  subtitle: { color: colors.muted, fontSize: 15, marginBottom: spacing.sm },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadow.card,
  },
  field: { gap: 6 },
  label: { fontSize: 14, fontWeight: "600", color: colors.brownSoft },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.ink,
    minHeight: 48,
  },
  inputMultiline: { minHeight: 88, textAlignVertical: "top" },
  fieldError: { color: colors.danger, fontSize: 12 },
  fieldHint: { color: colors.muted, fontSize: 12 },
  btn: { minHeight: 48, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  btnPrimary: { backgroundColor: colors.saffron },
  btnSecondary: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.borderStrong },
  btnGhost: { backgroundColor: "transparent" },
  btnDanger: { backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: "#edc6c0" },
  btnPrimaryText: { color: colors.white, fontWeight: "700", fontSize: 16 },
  btnText: { color: colors.brown, fontWeight: "600", fontSize: 16 },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, alignSelf: "flex-start" },
  badgeText: { fontSize: 12, fontWeight: "700" },
  errorBanner: {
    backgroundColor: colors.dangerSoft,
    borderColor: "#edc6c0",
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 6,
  },
  errorText: { color: colors.danger, fontSize: 14 },
  retry: { color: colors.danger, fontWeight: "700" },
  loading: { alignItems: "center", paddingVertical: spacing.xxl, gap: spacing.md },
  loadingLogo: { width: 44, height: 78, borderRadius: 6, backgroundColor: "#13100b" },
  empty: {
    alignItems: "center",
    padding: spacing.xl,
    gap: spacing.sm,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
  },
  emptyIcon: { fontSize: 30 },
  emptyTitle: { fontSize: 17, fontWeight: "600", color: colors.brown, textAlign: "center" },
  row: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap", alignItems: "center" },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  muted: { color: colors.muted, fontSize: 14 },
  stepBar: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap", marginBottom: spacing.sm },
  stepItem: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.white, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingRight: 10, paddingLeft: 4, paddingVertical: 4 },
  stepDot: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.cream, alignItems: "center", justifyContent: "center" },
  stepDotActive: { backgroundColor: colors.saffron },
  stepNum: { fontSize: 11, fontWeight: "700", color: colors.brownSoft },
  stepNumActive: { color: colors.white },
  stepLabel: { fontSize: 12, color: colors.brownSoft },
});

export const text = { muted: { color: colors.muted } };
