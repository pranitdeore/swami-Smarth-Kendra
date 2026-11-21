/** API contracts shared by the web and mobile clients. */

export type DateString = string;

export interface EventSummary {
  id: number;
  name_mr: string;
  name_en: string;
  event_type: string;
  start_date: DateString;
  end_date: DateString;
  description_mr: string | null;
  description_en: string | null;
  status: "draft" | "active" | "completed" | "cancelled";
  registration_start: DateString | null;
  registration_end: DateString | null;
  pahare_enabled: boolean;
  parayan_enabled: boolean;
  aarti_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface ParayanType {
  id: number;
  event_id: number;
  name_mr: string;
  name_en: string;
  description: string | null;
  is_active: boolean;
}

export interface AartiTime {
  id: number;
  event_id: number;
  aarti_time: string;
  label_mr: string;
  label_en: string;
  capacity: number;
  is_active: boolean;
}

export interface EventDetail extends EventSummary {
  parayan_types: ParayanType[];
  aarti_times: AartiTime[];
  pahare_dates: DateString[];
  pahare_slot_count: number;
  pahare_capacity: number;
  pahare_registered: number;
  parayan_count: number;
  aarti_count: number;
}

export interface PahareSlot {
  id: number;
  event_id: number;
  slot_date: DateString;
  start_time: string;
  end_time: string;
  capacity: number;
  is_active: boolean;
  note: string | null;
  booked: number;
  available: number;
  status: "available" | "few" | "full";
}

export interface SlotList {
  event_id: number;
  dates: DateString[];
  slots: PahareSlot[];
  summary: {
    total_slots: number;
    capacity: number;
    booked: number;
    available: number;
    full_slots: number;
  };
}

export interface DevoteeBrief {
  id: number;
  full_name_mr: string;
  full_name_en: string | null;
  mobile: string;
  village: string;
}

export interface Devotee extends DevoteeBrief {
  address: string | null;
  age: number | null;
  gender: string | null;
  notes: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface DevoteeInput {
  full_name_mr: string;
  full_name_en?: string | null;
  mobile: string;
  village?: string;
  address?: string | null;
  age?: number | null;
  gender?: string | null;
  notes?: string | null;
}

export type RegistrationStatus = "registered" | "cancelled" | "completed";
export type AttendanceStatus = "pending" | "present" | "absent" | "changed";

export interface PahareBooking {
  id: number;
  reference: string;
  event_id: number;
  slot_id: number;
  devotee_id: number;
  family_members: number;
  status: RegistrationStatus;
  attendance: AttendanceStatus;
  notes: string | null;
  cancel_reason: string | null;
  created_at: string;
  updated_at: string;
  devotee: DevoteeBrief | null;
  slot: PahareSlot | null;
}

export interface ParayanRegistration {
  id: number;
  reference: string;
  event_id: number;
  parayan_type_id: number;
  devotee_id: number;
  registration_date: DateString;
  status: RegistrationStatus;
  attendance: AttendanceStatus;
  notes: string | null;
  created_at: string;
  devotee: DevoteeBrief | null;
  parayan_type: ParayanType | null;
}

export interface AartiRegistration {
  id: number;
  reference: string;
  event_id: number;
  aarti_time_id: number;
  slot_date: DateString;
  devotee_id: number;
  family_members: number;
  status: RegistrationStatus;
  attendance: AttendanceStatus;
  notes: string | null;
  created_at: string;
  devotee: DevoteeBrief | null;
  aarti_time: AartiTime | null;
}

export type AartiDayStatus = "available" | "partial" | "full" | "closed";

export interface AartiSlot {
  aarti_time_id: number;
  slot_date: DateString;
  aarti_time: string;
  label_mr: string;
  label_en: string;
  is_active: boolean;
  capacity: number;
  booked: boolean;
  booked_count: number;
  available: number;
  status: Exclude<AartiDayStatus, "closed">;
  devotee_names: string[];
  registration_ids: number[];
}

export interface AartiCalendarDay {
  day: DateString;
  is_open: boolean;
  capacity: number;
  booked: number;
  status: AartiDayStatus;
}

export interface AartiCalendar {
  event_id: number;
  year: number;
  month: number;
  event_start: DateString;
  event_end: DateString;
  days: AartiCalendarDay[];
}

export interface AartiDay {
  event_id: number;
  day: DateString;
  is_open: boolean;
  note: string | null;
  capacity: number;
  booked: number;
  status: AartiDayStatus;
  slots: AartiSlot[];
}

export interface BookingConfirmation {
  reference: string;
  status: RegistrationStatus;
  message_mr: string;
  message_en: string;
  booking: PahareBooking;
}

export interface ParayanConfirmation {
  reference: string;
  status: RegistrationStatus;
  message_mr: string;
  message_en: string;
  registration: ParayanRegistration;
}

export interface AartiConfirmation {
  reference: string;
  status: RegistrationStatus;
  message_mr: string;
  message_en: string;
  registration: AartiRegistration;
}

export interface DashboardData {
  devotees: number;
  archived_devotees: number;
  active_events: number;
  upcoming_events: EventDetail[];
  pahare_registrations: number;
  pahare_available_slots: number;
  parayan_registrations: number;
  aarti_registrations: number;
  today_registrations: number;
  attendance_pending: number;
  recent_activity: {
    id: number;
    actor: string;
    action: string;
    entity_type: string;
    entity_id: string | null;
    details: string | null;
    created_at: string;
  }[];
  event_summary: {
    event_id: number;
    name_mr: string;
    name_en: string;
    status: string;
    start_date: string;
    pahare: number;
    parayan: number;
    aarti: number;
  }[];
}

/** Exactly two login roles: the admin and management staff. Devotees never log in. */
export type ManagementRole = "admin" | "management";

export interface ManagementUser {
  id: number;
  username: string;
  full_name: string;
  role: ManagementRole;
  is_active: boolean;
  is_archived: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
}

export interface StaffAccountCreated {
  user: ManagementUser;
  temporary_password: string;
}

export interface AuditEntry {
  id: number;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: string | null;
  created_at: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface PublicInfo {
  center: {
    name_mr: string;
    name_en: string;
    tagline_mr: string;
    tagline_en: string;
    address_mr: string;
    address_en: string;
  };
  active_events: EventDetail[];
  server_date: DateString;
}

export interface LookupResponse {
  pahare: PahareBooking[];
  parayan: ParayanRegistration[];
  aarti: AartiRegistration[];
}
