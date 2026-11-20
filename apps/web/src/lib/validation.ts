import type { TranslationKey } from "@shared/i18n";

export type PersonValues = {
  full_name_mr: string;
  full_name_en: string;
  mobile: string;
  village: string;
  address: string;
  notes: string;
  family_members: string;
};

export const emptyPerson: PersonValues = {
  full_name_mr: "",
  full_name_en: "",
  mobile: "",
  village: "",
  address: "",
  notes: "",
  family_members: "0",
};

export function validatePerson(values: PersonValues): Partial<Record<keyof PersonValues, TranslationKey>> {
  const errors: Partial<Record<keyof PersonValues, TranslationKey>> = {};
  if (values.full_name_mr.trim().length < 2) errors.full_name_mr = "validation.nameMin";
  const digits = values.mobile.replace(/\D/g, "");
  if (digits.length < 10) errors.mobile = "validation.mobileInvalid";
  if (values.village.trim().length < 1) errors.village = "validation.required";
  const family = Number(values.family_members);
  if (Number.isNaN(family) || family < 0) errors.family_members = "validation.required";
  return errors;
}

export function personPayload(values: PersonValues) {
  return {
    full_name_mr: values.full_name_mr.trim(),
    full_name_en: values.full_name_en.trim() || null,
    mobile: values.mobile.replace(/\D/g, ""),
    village: values.village.trim(),
    address: values.address.trim() || null,
    notes: values.notes.trim() || null,
  };
}
