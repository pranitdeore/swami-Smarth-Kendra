import { useMemo, useState } from "react";
import type { TranslationKey } from "@swami/shared";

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
  if (values.mobile.replace(/\D/g, "").length < 10) errors.mobile = "validation.mobileInvalid";
  if (values.village.trim().length < 1) errors.village = "validation.required";
  return errors;
}

export function personPayload(values: PersonValues) {
  return {
    full_name_mr: values.full_name_mr.trim(),
    full_name_en: values.full_name_en.trim() || null,
    mobile: values.mobile.replace(/\D/g, ""),
    village: values.village.trim(),
    address: values.address.trim() || null,
  };
}

export function usePersonForm(initial: PersonValues = emptyPerson) {
  const [values, setValues] = useState<PersonValues>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof PersonValues, TranslationKey>>>({});

  const setValue = (key: keyof PersonValues, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const reset = () => {
    setValues(initial);
    setErrors({});
  };

  const valid = useMemo(() => Object.keys(validatePerson(values)).length === 0, [values]);

  return { values, setValue, errors, setErrors, reset, valid };
}
