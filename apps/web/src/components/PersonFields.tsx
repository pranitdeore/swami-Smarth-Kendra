import type { TranslationKey } from "@shared/i18n";
import { useI18n } from "../i18n";
import { Field, TextArea, TextInput } from "./ui";
import type { PersonValues } from "../lib/validation";

export function PersonFields({
  values,
  errors,
  onChange,
  showNotes = true,
  showFamily = false,
}: {
  values: PersonValues;
  errors: Partial<Record<keyof PersonValues, TranslationKey>>;
  onChange: (key: keyof PersonValues, value: string) => void;
  showNotes?: boolean;
  showFamily?: boolean;
}) {
  const { t } = useI18n();
  const message = (key: keyof PersonValues) => {
    const code = errors[key];
    return code ? t(code) : undefined;
  };

  return (
    <div className="form-grid">
      <Field label={t("form.fullNameMr")} htmlFor="full_name_mr" required error={message("full_name_mr")}>
        <TextInput
          id="full_name_mr"
          name="full_name_mr"
          value={values.full_name_mr}
          onChange={(event) => onChange("full_name_mr", event.target.value)}
          placeholder="उदा. अनुज वाडनेरे"
          autoComplete="name"
          lang="mr"
          className={errors.full_name_mr ? "has-error" : ""}
        />
      </Field>

      <Field label={t("form.fullNameEn")} htmlFor="full_name_en" hint={t("form.fullNameEnHint")} error={message("full_name_en")}>
        <TextInput
          id="full_name_en"
          name="full_name_en"
          value={values.full_name_en}
          onChange={(event) => onChange("full_name_en", event.target.value)}
          placeholder="e.g. Anuj Wadnere"
          autoComplete="off"
          lang="en"
        />
      </Field>

      <Field label={t("common.mobile")} htmlFor="mobile" required hint={t("form.mobileHint")} error={message("mobile")}>
        <TextInput
          id="mobile"
          name="mobile"
          value={values.mobile}
          onChange={(event) => onChange("mobile", event.target.value)}
          placeholder="98220 11101"
          inputMode="numeric"
          autoComplete="tel"
          maxLength={16}
          className={errors.mobile ? "has-error" : ""}
        />
      </Field>

      <Field label={t("common.village")} htmlFor="village" required hint={t("form.villageHint")} error={message("village")}>
        <TextInput
          id="village"
          name="village"
          value={values.village}
          onChange={(event) => onChange("village", event.target.value)}
          placeholder="मनमाड"
          autoComplete="address-level2"
          lang="mr"
          className={errors.village ? "has-error" : ""}
        />
      </Field>

      <Field label={t("common.address")} htmlFor="address" hint={t("form.addressHint")}>
        <TextInput
          id="address"
          name="address"
          value={values.address}
          onChange={(event) => onChange("address", event.target.value)}
          placeholder="मनमाड, जि. नाशिक"
          autoComplete="street-address"
          lang="mr"
        />
      </Field>

      {showFamily ? (
        <Field label={t("common.familyMembers")} htmlFor="family_members" error={message("family_members")}>
          <TextInput
            id="family_members"
            name="family_members"
            type="number"
            min={0}
            max={50}
            value={values.family_members}
            onChange={(event) => onChange("family_members", event.target.value)}
          />
        </Field>
      ) : null}

      {showNotes ? (
        <div className="span-2">
          <Field label={t("common.notes")} htmlFor="notes" hint={t("form.notesHint")}>
            <TextArea
              id="notes"
              name="notes"
              value={values.notes}
              onChange={(event) => onChange("notes", event.target.value)}
              rows={2}
              lang="mr"
            />
          </Field>
        </div>
      ) : null}
    </div>
  );
}
