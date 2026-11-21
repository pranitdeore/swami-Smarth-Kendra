import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { BookingConfirmation, PahareSlot, PublicInfo } from "@swami/shared";
import { ApiError, api } from "../api";
import { useI18n } from "../i18n";
import { colors, radius, spacing } from "../theme";
import {
  Card,
  ErrorBanner,
  Field,
  Input,
  LoadingBlock,
  PrimaryButton,
  Screen,
  SectionTitle,
  StepBar,
} from "../components";
import { usePersonForm, validatePerson, personPayload } from "../usePerson";
import type { RootStackParamList } from "../navigation";

type Props = NativeStackScreenProps<RootStackParamList, "Pahare">;
type Gender = "female" | "male";

function toMinutes(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + (minutes || 0);
}

/** Same windows as the backend: women 08:00–20:00, men 20:00–08:00 across midnight. */
function matchesGender(slot: PahareSlot, gender: Gender): boolean {
  const start = toMinutes(slot.start_time);
  const end = toMinutes(slot.end_time);
  return gender === "female" ? start >= 480 && end <= 1200 : start >= 1200 || end <= 480;
}

function genderSortKey(slot: PahareSlot, gender: Gender): number {
  const start = toMinutes(slot.start_time);
  return gender === "male" && start < 1200 ? start + 1440 : start;
}

export function PahareScreen({ navigation }: Props) {
  const { t, lang, date, time, digits, errorText } = useI18n();
  const form = usePersonForm();
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(0);
  const [selectedDate, setSelectedDate] = useState("");
  const [slots, setSlots] = useState<PahareSlot[]>([]);
  const [slotId, setSlotId] = useState<number | null>(null);
  const [gender, setGender] = useState<Gender | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);

  const event = info?.active_events[0] ?? null;

  useEffect(() => {
    api<PublicInfo>("/api/v1/public/info", { auth: false })
      .then((data) => {
        setInfo(data);
        if (data.active_events[0]?.pahare_dates[0]) {
          setSelectedDate(data.active_events[0].pahare_dates[0]);
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.detail : "generic"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!event || !selectedDate || !gender) {
      setSlots([]);
      return;
    }
    let cancelled = false;
    setSlotsLoading(true);
    setSlotsError(null);
    api<{ slots: PahareSlot[] }>(
      `/api/v1/public/pahare/slots?event_id=${event.id}&date=${selectedDate}&gender=${gender}`,
      { auth: false },
    )
      .then((data) => {
        if (cancelled) return;
        // Older deployed backends ignore `gender`; filter and order on the client too.
        setSlots(
          data.slots
            .filter((slot) => matchesGender(slot, gender))
            .sort((a, b) => genderSortKey(a, gender) - genderSortKey(b, gender)),
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setSlots([]);
        setSlotsError(err instanceof ApiError ? err.detail : "generic");
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [event?.id, selectedDate, gender]);

  const next = () => {
    setError(null);
    if (step === 0) {
      const found = validatePerson(form.values);
      form.setErrors(found);
      if (Object.keys(found).length) return;
    }
    if (step === 1 && !selectedDate) return;
    if (step === 2 && (!gender || !slotId)) return;
    setStep((value) => value + 1);
  };

  const submit = async () => {
    if (!event || !slotId) return;
    setSubmitting(true);
    setError(null);
    try {
      const response = await api<BookingConfirmation>("/api/v1/public/pahare/bookings", {
        method: "POST",
        auth: false,
        body: {
          event_id: event.id,
          slot_id: slotId,
          devotee: personPayload(form.values),
          family_members: Number(form.values.family_members) || 0,
          notes: form.values.notes.trim() || null,
          gender,
        },
      });
      setConfirmation(response);
      setStep(3);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedSlot = slots.find((slot) => slot.id === slotId);

  if (loading) return <Screen scroll={false}>{<LoadingBlock />}</Screen>;

  if (!event) {
    return (
      <Screen title={t("pahare.title")} subtitle={t("pahare.subtitle")}>
        <Card>
          <Text style={styles.muted}>{t("home.noEvents")}</Text>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen title={t("pahare.title")} subtitle={t("pahare.subtitle")}>
      <StepBar
        current={step}
        labels={[t("form.stepName"), t("form.stepDate"), t("form.stepTime"), t("form.stepConfirm")]}
      />

      <Card>
        <Text style={styles.event}>{lang === "mr" ? event.name_mr : event.name_en}</Text>
        <Text style={styles.muted}>
          {date(event.start_date)} — {date(event.end_date)}
        </Text>
      </Card>

      {error ? <ErrorBanner message={errorText(error)} /> : null}

      {step === 0 ? (
        <Card>
          <SectionTitle>{t("form.stepName")}</SectionTitle>
          <Field label={t("form.fullNameMr")} error={form.errors.full_name_mr ? t(form.errors.full_name_mr) : undefined}>
            <Input value={form.values.full_name_mr} onChangeText={(v) => form.setValue("full_name_mr", v)} placeholder="उदा. अनुज वाडनेरे" />
          </Field>
          <Field label={t("form.fullNameEn")} hint={t("form.fullNameEnHint")}>
            <Input value={form.values.full_name_en} onChangeText={(v) => form.setValue("full_name_en", v)} placeholder="e.g. Anuj Wadnere" autoCapitalize="words" />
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
          <Field label={t("common.familyMembers")}>
            <Input value={form.values.family_members} onChangeText={(v) => form.setValue("family_members", v)} keyboardType="number-pad" />
          </Field>
          <Field label={t("common.notes")} hint={t("form.notesHint")}>
            <Input value={form.values.notes} onChangeText={(v) => form.setValue("notes", v)} multiline />
          </Field>
          <Text style={styles.tiny}>{t("form.privateNote")}</Text>
        </Card>
      ) : null}

      {step === 1 ? (
        <Card>
          <SectionTitle>{t("pahare.selectDate")}</SectionTitle>
          <View style={styles.chips}>
            {event.pahare_dates.map((day) => (
              <Pressable
                key={day}
                onPress={() => {
                  setSelectedDate(day);
                  setSlotId(null);
                  setGender(null);
                }}
                style={[styles.chip, selectedDate === day && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedDate === day && styles.chipTextActive]}>{date(day)}</Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card>
          <SectionTitle>{t("pahare.selectGender")}</SectionTitle>
          <Text style={styles.muted}>{t("pahare.genderHint")}</Text>
          <View style={styles.genderRow}>
            {(["female", "male"] as Gender[]).map((value) => (
              <Pressable
                key={value}
                onPress={() => {
                  setGender(value);
                  setSlotId(null);
                }}
                style={[styles.genderCard, gender === value && styles.genderCardActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: gender === value }}
              >
                <Text style={[styles.genderTitle, gender === value && styles.genderTitleActive]}>
                  {value === "female" ? t("pahare.female") : t("pahare.male")}
                </Text>
                <Text style={styles.genderWindow}>
                  {value === "female" ? t("pahare.femaleWindow") : t("pahare.maleWindow")}
                </Text>
              </Pressable>
            ))}
          </View>
          {gender && slots.length > 0 ? <Text style={styles.tiny}>{t("pahare.overnightNote")}</Text> : null}
          <SectionTitle>{t("pahare.selectSlot")}</SectionTitle>
          {slotsLoading ? <LoadingBlock /> : null}
          {!slotsLoading && slotsError ? <ErrorBanner message={errorText(slotsError)} /> : null}
          {!slotsLoading && !slotsError && !gender ? (
            <Text style={styles.muted}>{t("pahare.noGenderSlots")}</Text>
          ) : null}
          {!slotsLoading && !slotsError && gender && slots.length === 0 ? (
            <Text style={styles.muted}>{t("pahare.noSlots")}</Text>
          ) : null}
          <View style={styles.slots}>
            {slots.map((slot) => (
              <Pressable
                key={slot.id}
                onPress={() => setSlotId(slot.id)}
                disabled={slot.status === "full"}
                style={[
                  styles.slot,
                  slotId === slot.id && styles.slotActive,
                  slot.status === "full" && styles.slotFull,
                ]}
              >
                <Text style={styles.slotTime}>
                  {digits(time(slot.start_time))} – {digits(time(slot.end_time))}
                </Text>
                <Text style={styles.slotMeta}>
                  {slot.status === "full"
                    ? t("pahare.full")
                    : `${t("pahare.available")}: ${digits(String(slot.available))}/${digits(String(slot.capacity))}`}
                </Text>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}

      {step === 3 && confirmation ? (
        <Card style={{ alignItems: "center" }}>
          <Text style={styles.tick}>✓</Text>
          <SectionTitle>{t("form.confirmTitle")}</SectionTitle>
          <Text style={styles.muted}>{lang === "mr" ? confirmation.message_mr : confirmation.message_en}</Text>
          <Text style={styles.reference}>{confirmation.reference}</Text>
          <View style={styles.detail}>
            <Text style={styles.detailLabel}>{t("form.fullNameMr")}</Text>
            <Text style={styles.detailValue}>{confirmation.booking.devotee?.full_name_mr}</Text>
          </View>
          <View style={styles.detail}>
            <Text style={styles.detailLabel}>{t("common.date")}</Text>
            <Text style={styles.detailValue}>{date(confirmation.booking.slot?.slot_date)}</Text>
          </View>
          <View style={styles.detail}>
            <Text style={styles.detailLabel}>{t("common.time")}</Text>
            <Text style={styles.detailValue}>
              {digits(time(confirmation.booking.slot?.start_time))} – {digits(time(confirmation.booking.slot?.end_time))}
            </Text>
          </View>
          <Text style={styles.tiny}>{t("form.confirmNote")}</Text>
          <PrimaryButton label={t("form.goHome")} onPress={() => navigation.popToTop()} />
          <PrimaryButton
            label={t("form.another")}
            variant="secondary"
            onPress={() => {
              setConfirmation(null);
              form.reset();
              setSlotId(null);
              setGender(null);
              setStep(0);
            }}
          />
        </Card>
      ) : null}

      {step > 0 && step < 3 ? (
        <View style={styles.reviewRow}>
          <Pressable onPress={() => setStep((v) => v - 1)}>
            <Text style={styles.backLink}>← {t("common.previous")}</Text>
          </Pressable>
          <Text style={styles.muted}>
            {selectedSlot ? `${digits(time(selectedSlot.start_time))} – ${digits(time(selectedSlot.end_time))}` : ""}
          </Text>
        </View>
      ) : null}

      {step < 3 ? (
        step === 2 ? (
          <PrimaryButton
            label={submitting ? t("common.saving") : t("common.confirm")}
            onPress={submit}
            disabled={submitting || !slotId || slotsLoading}
          />
        ) : (
          <PrimaryButton label={`${t("common.next")} →`} onPress={next} disabled={step === 1 && !selectedDate} />
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14 },
  tiny: { color: colors.muted, fontSize: 12, textAlign: "center" },
  event: { fontSize: 17, fontWeight: "700", color: colors.brown },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.white },
  chipActive: { backgroundColor: colors.saffronSoft, borderColor: colors.saffron },
  chipText: { color: colors.brown, fontSize: 14 },
  chipTextActive: { fontWeight: "700", color: colors.saffronDeep },
  genderRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm, marginBottom: spacing.sm },
  genderCard: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 12, backgroundColor: colors.white, gap: 4 },
  genderCardActive: { borderColor: colors.saffron, backgroundColor: colors.saffronSoft },
  genderTitle: { fontSize: 16, fontWeight: "700", color: colors.brown },
  genderTitleActive: { color: colors.saffronDeep },
  genderWindow: { fontSize: 12, color: colors.muted },
  slots: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  slot: { width: "47%", borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 10, backgroundColor: colors.white, gap: 2 },
  slotActive: { borderColor: colors.saffron, backgroundColor: colors.saffronSoft },
  slotFull: { backgroundColor: colors.creamDeep, opacity: 0.7 },
  slotTime: { fontSize: 15, fontWeight: "700", color: colors.brown },
  slotMeta: { fontSize: 12, color: colors.muted },
  tick: { fontSize: 40, color: colors.success },
  reference: { fontSize: 20, fontWeight: "700", color: colors.brown, letterSpacing: 1, borderWidth: 1, borderStyle: "dashed", borderColor: colors.borderStrong, paddingHorizontal: 16, paddingVertical: 8, borderRadius: radius.md },
  detail: { flexDirection: "row", justifyContent: "space-between", width: "100%", borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 6 },
  detailLabel: { color: colors.muted, fontSize: 14 },
  detailValue: { color: colors.brown, fontWeight: "600", fontSize: 14, maxWidth: "60%", textAlign: "right" },
  reviewRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.md },
  backLink: { color: colors.maroon, fontWeight: "600" },
});
