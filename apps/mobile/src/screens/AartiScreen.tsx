import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { AartiConfirmation, AartiSlot, PublicInfo } from "@swami/shared";
import { ApiError, api } from "../api";
import { useI18n } from "../i18n";
import { colors, radius, spacing } from "../theme";
import { Card, ErrorBanner, Field, Input, LoadingBlock, PrimaryButton, Screen, SectionTitle } from "../components";
import { usePersonForm, personPayload, validatePerson } from "../usePerson";
import type { RootStackParamList } from "../navigation";

type Props = NativeStackScreenProps<RootStackParamList, "Aarti">;

function dateRange(start: string, end: string): string[] {
  const out: string[] = [];
  const cursor = new Date(`${start}T00:00:00`);
  const last = new Date(`${end}T00:00:00`);
  while (cursor <= last && out.length < 60) {
    out.push(cursor.toISOString().slice(0, 10));
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

export function AartiScreen({ navigation }: Props) {
  const { t, lang, date, time, digits, errorText } = useI18n();
  const form = usePersonForm();
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [slots, setSlots] = useState<AartiSlot[]>([]);
  const [timeId, setTimeId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<AartiConfirmation | null>(null);

  const event = info?.active_events[0] ?? null;
  const dates = event ? dateRange(event.start_date, event.end_date) : [];

  useEffect(() => {
    api<PublicInfo>("/api/v1/public/info", { auth: false })
      .then((data) => {
        setInfo(data);
        setSelectedDate(data.active_events[0]?.start_date ?? "");
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!event || !selectedDate) return;
    setTimeId(null);
    api<AartiSlot[]>(`/api/v1/public/aarti/slots?event_id=${event.id}&date=${selectedDate}`, { auth: false })
      .then(setSlots)
      .catch(() => setSlots([]));
  }, [event?.id, selectedDate]);

  const submit = async () => {
    if (!event || !timeId || !selectedDate) return;
    const found = validatePerson(form.values);
    form.setErrors(found);
    if (Object.keys(found).length) {
      setError("devotee_required");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await api<AartiConfirmation>("/api/v1/public/aarti/registrations", {
        method: "POST",
        auth: false,
        body: {
          event_id: event.id,
          aarti_time_id: timeId,
          slot_date: selectedDate,
          devotee: personPayload(form.values),
          family_members: Number(form.values.family_members) || 0,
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
            {date(confirmation.registration.slot_date)} · {digits(time(confirmation.registration.aarti_time?.aarti_time))}
          </Text>
          <Text style={styles.detail}>{confirmation.registration.devotee?.full_name_mr}</Text>
          <Text style={styles.muted}>{t("form.confirmNote")}</Text>
          <PrimaryButton label={t("form.goHome")} onPress={() => navigation.popToTop()} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen title={t("aarti.title")} subtitle={t("aarti.subtitle")}>
      {error ? <ErrorBanner message={errorText(error)} /> : null}
      {!event ? <Card><Text style={styles.muted}>{t("home.noEvents")}</Text></Card> : null}

      {event ? (
        <>
          <Card>
            <Text style={styles.event}>{lang === "mr" ? event.name_mr : event.name_en}</Text>
            <Text style={styles.muted}>{t("aarti.honorNote")}</Text>
            <View style={styles.chips}>
              {dates.map((day) => (
                <Pressable
                  key={day}
                  onPress={() => setSelectedDate(day)}
                  style={[styles.chip, selectedDate === day && styles.chipActive]}
                >
                  <Text style={[styles.chipText, selectedDate === day && styles.chipTextActive]}>{date(day)}</Text>
                </Pressable>
              ))}
            </View>
          </Card>

          <Card>
            <SectionTitle>{t("aarti.selectTime")}</SectionTitle>
            {slots.length === 0 ? <Text style={styles.muted}>{t("aarti.noSlots")}</Text> : null}
            <View style={styles.chips}>
              {slots.map((slot) => (
                <Pressable
                  key={slot.aarti_time_id}
                  onPress={() => setTimeId(slot.aarti_time_id)}
                  style={[styles.chip, timeId === slot.aarti_time_id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, timeId === slot.aarti_time_id && styles.chipTextActive]}>
                    {digits(time(slot.aarti_time))} · {lang === "mr" ? slot.label_mr : slot.label_en}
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
            <Field label={t("common.mobile")} error={form.errors.mobile ? t(form.errors.mobile) : undefined} hint={t("form.mobileHint")}>
              <Input value={form.values.mobile} onChangeText={(v) => form.setValue("mobile", v)} keyboardType="phone-pad" maxLength={16} />
            </Field>
            <Field label={t("common.village")} error={form.errors.village ? t(form.errors.village) : undefined}>
              <Input value={form.values.village} onChangeText={(v) => form.setValue("village", v)} placeholder={t("form.villageHint")} />
            </Field>
            <Field label={t("common.familyMembers")}>
              <Input value={form.values.family_members} onChangeText={(v) => form.setValue("family_members", v)} keyboardType="number-pad" />
            </Field>
            <Field label={t("common.notes")} hint={t("form.notesHint")}>
              <Input value={form.values.notes} onChangeText={(v) => form.setValue("notes", v)} multiline />
            </Field>
          </Card>

          <PrimaryButton
            label={submitting ? t("common.saving") : t("common.confirm")}
            onPress={submit}
            disabled={submitting || !timeId}
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14 },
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
