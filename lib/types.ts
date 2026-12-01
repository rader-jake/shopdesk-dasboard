/** Row shapes returned by the backend (SQLite columns, snake_case). */

export interface Lead {
  id: number;
  shop_id: string;
  lead_name: string | null;
  lead_phone: string | null;
  lead_vehicle: string | null;
  lead_special: string | null;
  call_status: string | null;
  call_id?: string | null;
  call_attempts?: number | null;
  /** "YYYY-MM-DD HH:mm" in the shop's local time, set when an appointment is booked. */
  booked_at: string | null;
  deposit_sent?: number | null;
  deposit_paid?: number | null;
  /** 1 = a human is handling it and the AI stays quiet. */
  manual_mode: number | null;
  /** SQLite CURRENT_TIMESTAMP — UTC, no zone suffix. */
  created_at: string;
}

export interface Message {
  id: number;
  lead_id: number;
  direction: "inbound" | "outbound";
  body: string;
  /** SQLite CURRENT_TIMESTAMP — UTC, no zone suffix. */
  created_at: string;
}

export interface CallLog {
  id: number;
  lead_id: number | null;
  shop_id: string;
  lead_name: string | null;
  lead_phone: string | null;
  outcome: string;
  notes: string | null;
  created_at: string;
}

/** Live state of a power-dialer session, as the backend reports it. */
export interface DialerSession {
  id: string;
  shop_id: string;
  state: "starting" | "dialing" | "connected" | "between" | "wrapup" | "paused" | "finished";
  paused: boolean;
  message: string;
  index: number;
  total: number;
  current: { lead_id: number; name: string; phone: string } | null;
  results: { lead_id: number; name: string; phone: string; outcome: string; seconds?: number }[];
}

export interface CalendarEvent {
  id: string;
  summary: string;
  /** ISO timestamp from Google Calendar. */
  start: string;
  /** Hour of day in the backend's timezone (Central). */
  hour: number;
  /** YYYY-MM-DD in the backend's timezone (Central). */
  date: string;
  isBlocked: boolean;
}

/** Internal staff note (never sent to the customer). */
export interface LeadNote {
  id: number;
  lead_id: number | null;
  /** Google Calendar event id, when the note was written from an appointment. */
  event_id: string | null;
  body: string;
  author: string | null;
  source: "appointment" | "call";
  /** ISO timestamp (UTC). */
  created_at: string;
}

export type LeadStatus =
  | "pending"
  | "sms_fallback"
  | "booked"
  | "confirmed"
  | "completed"
  | "mia"
  | "dead"
  | "opted_out"
  | "calling";

// ── Referrals ─────────────────────────────────────────────────────────────────

export type ReferralStatus = "pending" | "completed" | "void";

export interface ReferralRow {
  id: number;
  code: string;
  referrer_phone: string;
  referred_phone: string;
  referred_lead_id: number | null;
  status: ReferralStatus;
  source: "link" | "code" | "admin";
  discount_cents: number;
  revenue_cents: number | null;
  completed_at: string | null;
  void_reason: string | null;
  created_at: string;
  referrer_name: string | null;
  referred_name: string | null;
}

export interface ReferralSummary {
  total: number;
  pending: number;
  completed: number;
  void: number;
  revenue_cents: number;
  discount_redeemed_cents: number;
  discount_pending_cents: number;
}

export interface ReferralTopReferrer {
  phone: string;
  name: string | null;
  referrals: number;
  completed: number;
  revenue_cents: number;
}

export interface ReferralOverview {
  summary: ReferralSummary;
  top_referrers: ReferralTopReferrer[];
  referrals: ReferralRow[];
}

export interface ReferralCustomer {
  phone: string;
  name: string | null;
  is_customer: boolean;
  code: string | null;
  link: string | null;
  made: ReferralRow[];
  referred_by: ReferralRow | null;
}

export interface CustomerHit {
  name: string | null;
  phone: string;
}

export interface PastCustomer {
  phone: string;
  name: string | null;
  created_at: string;
  code: string | null;
  link: string | null;
  /** Friends this person has referred (pending + completed). */
  referrals: number;
}
