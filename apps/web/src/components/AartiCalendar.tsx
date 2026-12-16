import { useI18n } from "../i18n";
import { Button } from "./ui";
import type { AartiCalendarDay } from "@shared/types";

const MR_WEEKDAYS = ["रवि", "सोम", "मंगळ", "बुध", "गुरु", "शुक्र", "शनि"];
const EN_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function iso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function AartiCalendar({
  year,
  month,
  days,
  selected,
  onSelect,
  onMonth,
  busy,
}: {
  year: number;
  month: number;
  days: AartiCalendarDay[];
  selected: string;
  onSelect: (day: string) => void;
  onMonth: (year: number, month: number) => void;
  busy?: boolean;
}) {
  const { t, lang, digits } = useI18n();
  const byDay = new Map(days.map((entry) => [entry.day, entry]));
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const todayIso = new Date().toISOString().slice(0, 10);

  const monthLabel = new Intl.DateTimeFormat(lang === "mr" ? "mr-IN" : "en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));

  const shift = (delta: number) => {
    const next = new Date(Date.UTC(year, month - 1 + delta, 1));
    onMonth(next.getUTCFullYear(), next.getUTCMonth() + 1);
  };

  const goToday = () => {
    const now = new Date();
    onMonth(now.getFullYear(), now.getMonth() + 1);
    onSelect(iso(now.getFullYear(), now.getMonth() + 1, now.getDate()));
  };

  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className={`aarti-calendar ${busy ? "is-busy" : ""}`.trim()}>
      <div className="aarti-calendar__head">
        <button type="button" className="cal-nav" onClick={() => shift(-1)} aria-label={t("aarti.prevMonth")}>
          ‹
        </button>
        <div className="aarti-calendar__title">
          <strong>{monthLabel}</strong>
        </div>
        <button type="button" className="cal-nav" onClick={() => shift(1)} aria-label={t("aarti.nextMonth")}>
          ›
        </button>
        <Button type="button" variant="secondary" size="sm" className="cal-today" onClick={goToday}>
          {t("aarti.today")}
        </Button>
      </div>

      <div className="cal-weekdays" aria-hidden="true">
        {(lang === "mr" ? MR_WEEKDAYS : EN_WEEKDAYS).map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>

      <div className="cal-grid" role="grid" aria-label={t("aarti.calendar")}>
        {cells.map((dayNumber, index) => {
          if (dayNumber === null) return <span key={`blank-${index}`} className="cal-day cal-day--blank" />;
          const key = iso(year, month, dayNumber);
          const entry = byDay.get(key);
          const status = entry?.status ?? "closed";
          return (
            <button
              key={key}
              type="button"
              role="gridcell"
              className={`cal-day cal-day--${status} ${selected === key ? "is-selected" : ""} ${todayIso === key ? "is-today" : ""}`.trim()}
              onClick={() => onSelect(key)}
              aria-pressed={selected === key}
              aria-label={`${key} — ${t(
                status === "closed"
                  ? "aarti.legendClosed"
                  : status === "full"
                    ? "aarti.legendFull"
                    : status === "partial"
                      ? "aarti.legendPartial"
                      : "aarti.legendAvailable",
              )}`}
            >
              <span className="cal-day__num">{digits(String(dayNumber))}</span>
              {entry ? <span className="cal-day__dot" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>

      <div className="cal-legend">
        <span className="cal-legend__label">{t("aarti.legend")}</span>
        <span><i className="cal-swatch cal-swatch--available" />{t("aarti.legendAvailable")}</span>
        <span><i className="cal-swatch cal-swatch--partial" />{t("aarti.legendPartial")}</span>
        <span><i className="cal-swatch cal-swatch--full" />{t("aarti.legendFull")}</span>
        <span><i className="cal-swatch cal-swatch--closed" />{t("aarti.legendClosed")}</span>
      </div>
    </div>
  );
}
