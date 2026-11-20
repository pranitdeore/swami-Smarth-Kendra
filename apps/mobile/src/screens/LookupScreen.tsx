import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { LookupResponse } from "@swami/shared";
import { ApiError, api } from "../api";
import { useI18n } from "../i18n";
import { colors, spacing } from "../theme";
import { Badge, Card, ErrorBanner, Field, Input, PrimaryButton, Screen, SectionTitle } from "../components";

export function LookupScreen() {
  const { t, lang, date, time, digits, errorText } = useI18n();
  const [reference, setReference] = useState("");
  const [mobile, setMobile] = useState("");
  const [result, setResult] = useState<LookupResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError(null);
    setResult(null);
    if (reference.trim().length < 4 || mobile.replace(/\D/g, "").length < 10) {
      setError("validation.mobileInvalid");
      return;
    }
    setLoading(true);
    try {
      const query = new URLSearchParams({ reference: reference.trim().toUpperCase(), mobile: mobile.trim() });
      const data = await api<LookupResponse>(`/api/v1/public/lookup?${query.toString()}`, { auth: false });
      setResult(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "generic");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen title={t("lookup.title")} subtitle={t("lookup.subtitle")}>
      <Card>
        <Field label={t("common.reference")}>
          <Input
            value={reference}
            onChangeText={(v) => setReference(v.toUpperCase())}
            placeholder={t("lookup.referencePlaceholder")}
            autoCapitalize="characters"
          />
        </Field>
        <Field label={t("common.mobile")} hint={t("form.mobileHint")}>
          <Input value={mobile} onChangeText={setMobile} keyboardType="phone-pad" maxLength={16} />
        </Field>
        {error ? <ErrorBanner message={errorText(error)} /> : null}
        <PrimaryButton label={loading ? t("common.loading") : t("lookup.submit")} onPress={submit} disabled={loading} />
        <Text style={styles.tiny}>{t("lookup.help")}</Text>
      </Card>

      {result ? (
        <>
          {result.pahare.map((booking) => (
            <Card key={booking.reference}>
              <SectionTitle>🕉️ {t("pahare.seva")}</SectionTitle>
              <Badge label={t(`status.${booking.status}` as never)} tone="success" />
              <Text style={styles.row}>{t("common.reference")}: {booking.reference}</Text>
              <Text style={styles.row}>{t("common.name")}: {booking.devotee?.full_name_mr}</Text>
              <Text style={styles.row}>
                {t("common.date")}: {date(booking.slot?.slot_date)}
              </Text>
              <Text style={styles.row}>
                {t("common.time")}: {digits(time(booking.slot?.start_time))} – {digits(time(booking.slot?.end_time))}
              </Text>
            </Card>
          ))}
          {result.parayan.map((registration) => (
            <Card key={registration.reference}>
              <SectionTitle>📖 {t("parayan.title")}</SectionTitle>
              <Badge label={t(`status.${registration.status}` as never)} tone="success" />
              <Text style={styles.row}>{t("common.reference")}: {registration.reference}</Text>
              <Text style={styles.row}>{t("common.name")}: {registration.devotee?.full_name_mr}</Text>
              <Text style={styles.row}>
                {t("parayan.selectType")}:{" "}
                {lang === "mr" ? registration.parayan_type?.name_mr : registration.parayan_type?.name_en}
              </Text>
            </Card>
          ))}
          {result.aarti.map((registration) => (
            <Card key={registration.reference}>
              <SectionTitle>🪔 {t("aarti.title")}</SectionTitle>
              <Badge label={t(`status.${registration.status}` as never)} tone="success" />
              <Text style={styles.row}>{t("common.reference")}: {registration.reference}</Text>
              <Text style={styles.row}>{t("common.name")}: {registration.devotee?.full_name_mr}</Text>
              <Text style={styles.row}>{t("common.date")}: {date(registration.slot_date)}</Text>
              <Text style={styles.row}>{t("aarti.selectTime")}: {digits(time(registration.aarti_time?.aarti_time))}</Text>
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiny: { color: colors.muted, fontSize: 12 },
  row: { color: colors.brown, fontSize: 14 },
});
