import { useEffect, useState } from "react";
import type { EventDetail, PahareSlot, PublicInfo } from "@shared/types";
import { api } from "../api";

export function usePublicInfo() {
  const [info, setInfo] = useState<PublicInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<PublicInfo>("/api/v1/public/info")
      .then((data) => {
        if (alive) setInfo(data);
      })
      .catch((err) => {
        if (alive) setError(err.detail ?? "network");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  return { info, events: info?.active_events ?? [], loading, error };
}

export function useSlots(eventId: number | null, slotDate: string | null, gender?: "male" | "female" | null) {
  const [slots, setSlots] = useState<PahareSlot[]>([]);
  const [dates, setDates] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!eventId) {
      setSlots([]);
      setDates([]);
      return;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    const query = new URLSearchParams({ event_id: String(eventId) });
    if (slotDate) query.set("date", slotDate);
    if (gender) query.set("gender", gender);
    api<{ dates: string[]; slots: PahareSlot[] }>(`/api/v1/public/pahare/slots?${query.toString()}`)
      .then((data) => {
        if (!alive) return;
        setDates(data.dates);
        setSlots(data.slots);
      })
      .catch((err) => alive && setError(err.detail ?? "generic"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [eventId, slotDate, gender]);

  return { slots, dates, loading, error };
}

export function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export type { EventDetail };
