import { useEffect, useState } from "react";
import type { Devotee, Paged } from "@shared/types";
import { api } from "../api";
import { useI18n } from "../i18n";
import { Alert, Button, TextInput } from "./ui";
import { PersonFields } from "./PersonFields";
import { useDebounced } from "../lib/hooks";
import { emptyPerson, validatePerson, type PersonValues } from "../lib/validation";

export type DevoteeSelection =
  | { mode: "existing"; devotee: Devotee }
  | { mode: "new"; person: PersonValues };

export function DevoteePicker({
  value,
  onChange,
  showFamily = false,
}: {
  value: DevoteeSelection | null;
  onChange: (selection: DevoteeSelection | null) => void;
  showFamily?: boolean;
}) {
  const { t, digits } = useI18n();
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query);
  const [results, setResults] = useState<Devotee[]>([]);
  const [loading, setLoading] = useState(false);
  const [person, setPerson] = useState<PersonValues>({ ...emptyPerson, ...(value?.mode === "new" ? value.person : {}) });
  const [errors, setErrors] = useState<Partial<Record<keyof PersonValues, never>>>({});

  useEffect(() => {
    if (mode !== "existing") return;
    const params = new URLSearchParams({ page_size: "8" });
    if (debounced.trim()) params.set("q", debounced.trim());
    setLoading(true);
    api<Paged<Devotee>>(`/api/v1/management/devotees?${params.toString()}`)
      .then((data) => setResults(data.items))
      .catch(() => setResults([]))
      .finally(() => setLoading(false));
  }, [mode, debounced]);

  const select = (devotee: Devotee) => {
    onChange({ mode: "existing", devotee });
  };

  const updatePerson = (key: keyof PersonValues, raw: string) => {
    const next = { ...person, [key]: raw };
    setPerson(next);
    setErrors((prev) => ({ ...prev, [key]: undefined as never }));
    const found = validatePerson(next);
    if (Object.keys(found).length === 0) {
      onChange({ mode: "new", person: next });
    }
  };

  if (value?.mode === "existing") {
    return (
      <div className="card card--cream card--tight">
        <div className="row-between">
          <div>
            <div className="tiny muted">{t("form.selectedDevotee")}</div>
            <strong>{value.devotee.full_name_mr}</strong>
            <div className="small muted">
              {digits(value.devotee.mobile)} · {value.devotee.village}
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => onChange(null)}>
            {t("form.changeDevotee")}
          </Button>
        </div>
        {showFamily ? <p className="tiny muted mb-0 mt-2">{t("common.familyMembers")}: {person.family_members}</p> : null}
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className={`tab ${mode === "existing" ? "is-active" : ""}`.trim()}
          aria-selected={mode === "existing"}
          onClick={() => setMode("existing")}
        >
          {t("form.searchExisting")}
        </button>
        <button
          type="button"
          role="tab"
          className={`tab ${mode === "new" ? "is-active" : ""}`.trim()}
          aria-selected={mode === "new"}
          onClick={() => setMode("new")}
        >
          {t("form.newDevotee")}
        </button>
      </div>

      {mode === "existing" ? (
        <div className="stack">
          <TextInput
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("common.searchPlaceholder")}
            aria-label={t("form.searchExisting")}
          />
          {loading ? <span className="small muted">{t("common.loading")}</span> : null}
          <div className="stack-sm">
            {results.map((devotee) => (
              <button
                key={devotee.id}
                type="button"
                className="slot"
                onClick={() => select(devotee)}
                style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
              >
                <span>
                  <strong>{devotee.full_name_mr}</strong>
                  <div className="slot__meta">
                    {digits(devotee.mobile)} · {devotee.village}
                  </div>
                </span>
                <span className="badge badge--info">{t("form.useThis")}</span>
              </button>
            ))}
            {!loading && results.length === 0 ? <Alert kind="info">{t("devotees.empty")}</Alert> : null}
          </div>
        </div>
      ) : (
        <PersonFields values={person} errors={errors} onChange={updatePerson} showFamily={showFamily} />
      )}
    </div>
  );
}
