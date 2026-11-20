import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { PublicInfo } from "@swami/shared";
import { api } from "../api";
import { useI18n } from "../i18n";
import { colors, radius, shadow, spacing } from "../theme";
import { Badge, Card, EmptyBlock, LoadingBlock, Screen } from "../components";
import type { RootStackParamList } from "../navigation";

type Props = NativeStackScreenProps<RootStackParamList, "Home">;

export function HomeScreen({ navigation }: Props) {
  const { t, lang, setLang, date, digits } = useI18n();
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<PublicInfo>("/api/v1/public/info", { auth: false })
      .then(setInfo)
      .catch(() => setInfo(null))
      .finally(() => setLoading(false));
  }, []);

  const services = [
    { key: "Pahare", icon: "🕉️", title: t("nav.pahare"), text: t("home.pahareDesc") },
    { key: "Parayan", icon: "📖", title: t("nav.parayan"), text: t("home.parayanDesc") },
    { key: "Aarti", icon: "🪔", title: t("nav.aarti"), text: t("home.aartiDesc") },
    { key: "Lookup", icon: "🔎", title: t("nav.lookup"), text: t("home.lookupDesc") },
  ] as const;

  return (
    <Screen>
      <View style={styles.brandRow}>
        <View style={styles.logoFrame}>
          <Image
            source={require("../../assets/branding/swami-samarth-logo.webp")}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="श्री स्वामी समर्थ — अधिकृत लोगो"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.brandTitle}>{t("app.name")}</Text>
          <Text style={styles.brandSub}>
            {t("app.place")} · {t("app.tagline")}
          </Text>
        </View>
      </View>

      <View style={styles.langRow}>
        <Pressable
          onPress={() => setLang("mr")}
          style={[styles.langBtn, lang === "mr" && styles.langBtnActive]}
          accessibilityRole="button"
        >
          <Text style={[styles.langText, lang === "mr" && styles.langTextActive]}>मराठी</Text>
        </Pressable>
        <Pressable
          onPress={() => setLang("en")}
          style={[styles.langBtn, lang === "en" && styles.langBtnActive]}
          accessibilityRole="button"
        >
          <Text style={[styles.langText, lang === "en" && styles.langTextActive]}>English</Text>
        </Pressable>
      </View>

      <View style={styles.hero}>
        <View style={styles.heroLogoFrame}>
          <Image
            source={require("../../assets/branding/swami-samarth-logo.webp")}
            style={styles.heroLogo}
            resizeMode="contain"
            accessibilityLabel="श्री स्वामी समर्थ"
          />
        </View>
        <Text style={styles.heroEyebrow}>{t("app.tagline")}</Text>
        <Text style={styles.heroTitle}>{t("app.name")}</Text>
        <Text style={styles.heroSub}>{t("home.intro")}</Text>
      </View>

      {loading ? <LoadingBlock /> : null}
      {!loading && (!info || info.active_events.length === 0) ? (
        <EmptyBlock title={t("home.noEvents")} />
      ) : null}

      {info?.active_events.map((event) => (
        <Card key={event.id}>
          <View style={styles.eventHead}>
            <Text style={styles.eventTitle}>{lang === "mr" ? event.name_mr : event.name_en}</Text>
            <Badge label={t("home.registrationOpen")} tone="success" />
          </View>
          <Text style={styles.muted}>
            {date(event.start_date)} — {date(event.end_date)}
          </Text>
          <Text style={styles.eventDesc}>{lang === "mr" ? event.description_mr : event.description_en}</Text>
          <Text style={styles.muted}>
            🕉️ {digits(String(event.pahare_slot_count))} {t("pahareMgmt.slots")} · 📖{" "}
            {digits(String(event.parayan_count))} · 🪔 {digits(String(event.aarti_count))}
          </Text>
        </Card>
      ))}

      <Text style={styles.sectionTitle}>{t("home.services")}</Text>
      {services.map((service) => (
        <Pressable
          key={service.key}
          onPress={() => navigation.navigate(service.key)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.service, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.serviceIcon}>{service.icon}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.serviceTitle}>{service.title}</Text>
            <Text style={styles.muted}>{service.text}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}

      <Pressable onPress={() => navigation.navigate("ManagementLogin")} style={styles.management}>
        <Text style={styles.managementText}>🔒 {t("home.managementEntry")}</Text>
        <Text style={styles.tiny}>{t("home.managementNote")}</Text>
      </Pressable>

      <Text style={styles.footer}>
        {t("app.tagline")} · {t("home.trustLine")}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  logoFrame: {
    backgroundColor: "#13100b",
    borderRadius: 10,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.goldSoft,
  },
  logo: { width: 36, height: 64, borderRadius: 7 },
  brandTitle: { fontSize: 17, fontWeight: "700", color: colors.brown },
  brandSub: { fontSize: 12, color: colors.muted },
  langRow: { flexDirection: "row", gap: 6 },
  langBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  langBtnActive: { backgroundColor: colors.saffron, borderColor: colors.saffron },
  langText: { fontSize: 13, color: colors.brownSoft },
  langTextActive: { color: colors.white, fontWeight: "700" },
  hero: {
    backgroundColor: colors.cream,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.goldSoft,
    padding: spacing.xl,
    gap: spacing.sm,
    ...shadow.card,
  },
  heroLogoFrame: {
    alignSelf: "center",
    backgroundColor: "#13100b",
    borderRadius: 14,
    padding: 6,
    borderWidth: 1,
    borderColor: colors.gold,
    marginBottom: spacing.sm,
  },
  heroLogo: { width: 84, height: 149, borderRadius: 9 },
  heroEyebrow: { color: colors.maroon, fontSize: 12, letterSpacing: 2 },
  heroTitle: { fontSize: 25, fontWeight: "700", color: colors.brown },
  heroSub: { color: colors.brownSoft, fontSize: 15 },
  eventHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  eventTitle: { fontSize: 17, fontWeight: "700", color: colors.brown, flex: 1 },
  eventDesc: { color: colors.brownSoft, fontSize: 14 },
  muted: { color: colors.muted, fontSize: 14 },
  tiny: { color: colors.muted, fontSize: 12 },
  sectionTitle: { fontSize: 20, fontWeight: "700", color: colors.brown, marginTop: spacing.sm },
  service: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadow.card,
  },
  serviceIcon: { fontSize: 26 },
  serviceTitle: { fontSize: 16, fontWeight: "700", color: colors.brown },
  chevron: { fontSize: 24, color: colors.saffron },
  management: {
    marginTop: spacing.md,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 4,
  },
  managementText: { color: colors.brown, fontWeight: "600" },
  footer: { textAlign: "center", color: colors.muted, fontSize: 12, marginTop: spacing.lg },
});
