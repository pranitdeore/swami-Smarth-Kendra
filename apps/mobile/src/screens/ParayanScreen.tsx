import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { ParayanConfirmation, ParayanType, PublicInfo } from "@swami/shared";
import { ApiError, api } from "../api";
import { useI18n } from "../i18n";
import { colors, radius, spacing } from "../theme";
import { Card, ErrorBanner, Field, Input, LoadingBlock, PrimaryButton, Screen, SectionTitle } from "../components";
import { usePersonForm, personPayload, validatePerson } from "../usePerson";
import type { RootStackParamList } from "../navigation";

type Props = NativeStackScreenProps<RootStackParamList, "Parayan">;

export function ParayanScreen({ navigation }: Props) {
  const { t, lang, date, digits, errorText } = useI18n();
  const form = usePersonForm();
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [types, setTypes] = useState<ParayanType[]>([]);
  const [typeId, setTypeId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<ParayanConfirmation | null>(null);

  const event = info?.active_events[0] ?? null;

  useEffect(() => {
    api<PublicInfo>("/api/v1/public/info", { auth: false })
      .then(async (data) => {
        setInfo(data);
        const first = data.active_events[0];
        if (first) {
          const rows = await api<ParayanType[]>(`/api/v1/public/parayan/types?event_id=${first.id}`, { auth: false });
          setTypes(rows);
          setTypeId(rows[0]?.id ?? null);
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));
  }, []);

  const submit = async () => {
    if (!event || !typeId) return;
    const found = validatePerson(form.values);
    form.setErrors(found);
    if (Object.keys(found).length) {
      setError("devotee_required");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await api<ParayanConfirmation>("/api/v1/public/parayan/registrations", {
        method: "POST",
        auth: false,
        body: {
          event_id: event.id,
          parayan_type_id: typeId,
          devotee: personPayload(form.values),
          notes: form.values.notes.trim() || null,
        },
      });
      setConfirmation(response);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Screen scroll={false}>{<LoadingBlock />}</Screen>;

  if (confirmation) {
    return (
      <Screen title={t("form.confirmTitle")}>
        <Card style={{ alignItems: "center" }}>
          <Text style={styles.tick}>✓</Text>
          <Text style={styles.muted}>{lang === "mr" ? confirmation.message_mr : confirmation.message_en}</Text>
          <Text style={styles.reference}>{confirmation.reference}</Text>
          <Text style={styles.detail}>
            {t("parayan.selectType")}: {lang === "mr" ? confirmation.registration.parayan_type?.name_mr : confirmation.registration.parayan_type?.name_en}
          </Text>
          <Text style={styles.detail}>
            {t("common.name")}: {confirmation.registration.devotee?.full_name_mr}
          </Text>
          <Text style={styles.muted}>{t("form.confirmNote")}</Text>
          <PrimaryButton label={t("form.goHome")} onPress={() => navigation.popToTop()} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen title={t("parayan.title")} subtitle={t("parayan.subtitle")}>
      {error ? <ErrorBanner message={errorText(error)} /> : null}
      {!event ? <Card><Text style={styles.muted}>{t("home.noEvents")}</Text></Card> : null}

      {event ? (
        <>
          <Card>
            <Text style={styles.event}>{lang === "mr" ? event.name_mr : event.name_en}</Text>
            <Text style={styles.muted}>
              {date(event.start_date)} — {date(event.end_date)} · {digits(String(event.parayan_count))}{" "}
              {t("parayan.title")}
            </Text>
          </Card>

          <Card>
            <SectionTitle>{t("parayan.selectType")}</SectionTitle>
            <View style={styles.chips}>
              {types.map((type) => (
                <Pressable
                  key={type.id}
                  onPress={() => setTypeId(type.id)}
                  style={[styles.chip, typeId === type.id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, typeId === type.id && styles.chipTextActive]}>
                    {lang === "mr" ? type.name_mr : type.name_en}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Card>

          <Card>
            <SectionTitle>{t("form.stepName")}</SectionTitle>
            <Field label={t("form.fullNameMr")} error={form.errors.full_name_mr ? t(form.errors.full_name_mr) : undefined}>
              <Input value={form.values.full_name_mr} onChangeText={(v) => form.setValue("full_name_mr", v)} placeholder="उदा. अनुज वाडनेरे" />
            </Field>
            <Field label={t("form.fullNameEn")} hint={t("form.fullNameEnHint")}>
              <Input value={form.values.full_name_en} onChangeText={(v) => form.setValue("full_name_en", v)} autoCapitalize="words" />
            </Field>
            <Field label={t("common.mobile")} error={form.errors.mobile ? t(form.errors.mobile) : undefined} hint={t("form.mobileHint")}>
              <Input value={form.values.mobile} onChangeText={(v) => form.setValue("mobile", v)} keyboardType="phone-pad" maxLength={16} />
            </Field>
            <Field label={t("common.village")} error={form.errors.village ? t(form.errors.village) : undefined}>
              <Input value={form.values.village} onChangeText={(v) => form.setValue("village", v)} placeholder={t("form.villageHint")} />
            </Field>
            <Field label={t("common.address")} hint={t("form.addressHint")}>
              <Input value={form.values.address} onChangeText={(v) => form.setValue("address", v)} />
            </Field>
            <Field label={t("common.notes")} hint={t("form.notesHint")}>
              <Input value={form.values.notes} onChangeText={(v) => form.setValue("notes", v)} multiline />
            </Field>
            <Text style={styles.tiny}>{t("form.privateNote")}</Text>
          </Card>

          <PrimaryButton
            label={submitting ? t("common.saving") : t("common.confirm")}
            onPress={submit}
            disabled={submitting || !typeId}
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14 },
  tiny: { color: colors.muted, fontSize: 12 },
  event: { fontSize: 17, fontWeight: "700", color: colors.brown },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: colors.white },
  chipActive: { backgroundColor: colors.saffronSoft, borderColor: colors.saffron },
  chipText: { color: colors.brown, fontSize: 14 },
  chipTextActive: { fontWeight: "700", color: colors.saffronDeep },
  tick: { fontSize: 40, color: colors.success },
  reference: { fontSize: 20, fontWeight: "700", color: colors.brown, letterSpacing: 1 },
  detail: { fontSize: 14, color: colors.brown, textAlign: "center" },
});
