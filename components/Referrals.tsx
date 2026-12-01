"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Copy, Download, Gift, Search, Share2, UserPlus } from "lucide-react";
import { encode } from "uqr";
import { useDashboard } from "@/components/DashboardProvider";
import { StatCard } from "@/components/StatsRow";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Modal } from "@/components/ui/modal";
import { EmptyState, Notice, Spinner } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import {
  ApiError,
  attributeReferral,
  completeAppointment,
  getReferralCustomer,
  getReferralOverview,
  importReferralCustomers,
  listPastCustomers,
  removePastCustomer,
  searchReferralCustomers,
  voidReferral,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { fmtDate, fmtPhone } from "@/lib/format";
import type { CustomerHit, Lead, PastCustomer, ReferralCustomer, ReferralOverview, ReferralRow, ReferralStatus } from "@/lib/types";

const inputCls =
  "w-full rounded-xl border border-line bg-surface2 px-3.5 py-3 text-base outline-none transition placeholder:text-muted/60 focus:border-accent/50";
const labelCls = "mb-1.5 block text-[11px] font-semibold tracking-[0.1em] text-muted uppercase";
const cardCls = "rounded-xl border border-line bg-surface";

const last10 = (p: string | null | undefined) => (p ?? "").replace(/\D/g, "").slice(-10);
const money = (cents: number) =>
  `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const errMsg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

const STATUS_STYLE: Record<ReferralStatus, string> = {
  pending: "border-line2 text-muted",
  completed: "border-accent/30 bg-accent/10 text-accent",
  void: "border-danger/30 bg-danger/10 text-danger",
};
const STATUS_LABEL: Record<ReferralStatus, string> = { pending: "Pending", completed: "Completed", void: "Voided" };

function Chip({ status }: { status: ReferralStatus }) {
  return (
    <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide", STATUS_STYLE[status])}>
      {STATUS_LABEL[status]}
    </span>
  );
}

// ─── Main section ─────────────────────────────────────────────────────────────
export function Referrals() {
  const { shop, refresh } = useDashboard();
  const toast = useToast();
  const [data, setData] = useState<ReferralOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | ReferralStatus>("all");
  const [customerPhone, setCustomerPhone] = useState<string | null>(null);
  const [completing, setCompleting] = useState<ReferralRow | null>(null);
  const [voiding, setVoiding] = useState<ReferralRow | null>(null);
  const [crediting, setCrediting] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await getReferralOverview(shop.adminSecret));
      setError(null);
    } catch (e) {
      setError(errMsg(e, "Couldn’t load referrals"));
    }
  }, [shop.adminSecret]);

  useEffect(() => {
    let cancelled = false;
    getReferralOverview(shop.adminSecret)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError(null);
      })
      .catch((e) => !cancelled && setError(errMsg(e, "Couldn’t load referrals")));
    return () => {
      cancelled = true;
    };
  }, [shop.adminSecret]);

  const rows = useMemo(() => (data?.referrals ?? []).filter((r) => filter === "all" || r.status === filter), [data, filter]);

  const doVoid = async () => {
    if (!voiding?.referred_lead_id) return;
    setBusy(true);
    try {
      await voidReferral(shop.adminSecret, voiding.referred_lead_id);
      toast("Referral voided");
      setVoiding(null);
      await load();
    } catch (e) {
      toast(errMsg(e, "Couldn’t void that referral"), "error");
    } finally {
      setBusy(false);
    }
  };

  if (!data && !error) return <Spinner label="Loading referrals…" />;
  const s = data?.summary;

  return (
    <div className="space-y-6">
      {error && <Notice>{error}</Notice>}

      {s && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <StatCard accent value={s.total} label="Referred bookings" />
            <StatCard value={s.pending} label="Pending" />
            <StatCard value={s.completed} label="Completed" />
            <StatCard value={money(s.revenue_cents)} label="Revenue" />
            <StatCard value={money(s.discount_redeemed_cents)} label="Discounts given" />
          </div>
          <p className="-mt-3 text-xs text-muted">
            Only completed, paid jobs count as successful. {s.pending > 0 && `${money(s.discount_pending_cents)} in discounts is promised on pending bookings. `}
            Revenue is what referred customers paid in total.
          </p>
        </>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={cardCls}>
          <h2 className="border-b border-line px-5 py-3 text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">Top referrers</h2>
          {data && data.top_referrers.length > 0 ? (
            <ol>
              {data.top_referrers.map((t, i) => (
                <li key={t.phone} className="border-b border-line last:border-b-0">
                  <button
                    onClick={() => setCustomerPhone(t.phone)}
                    className="flex w-full items-center gap-3 px-5 py-3 text-left text-sm transition hover:bg-text/[0.025]"
                  >
                    <span className="w-5 text-muted">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{t.name || fmtPhone(t.phone)}</span>
                    <span className="text-muted">
                      {t.referrals} referred · {t.completed} done
                    </span>
                    <span className="w-16 text-right">{money(t.revenue_cents)}</span>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState icon={Gift}>No referrals yet. Share a customer’s link and they’ll show up here.</EmptyState>
          )}
        </section>

        <section className={cn(cardCls, "p-5")}>
          <h2 className="mb-3 text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">Customer links &amp; history</h2>
          <p className="mb-3 text-sm text-muted">Find a customer to get their personal link, QR code and referral history.</p>
          <CustomerSearch onPick={(c) => setCustomerPhone(c.phone)} />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="accent-soft" onClick={() => setCrediting(true)}>
              <UserPlus className="size-4" /> Credit a referral manually
            </Button>
          </div>
        </section>
      </div>

      <section className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
          <h2 className="text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">Referral activity</h2>
          <div className="flex gap-1.5">
            {(["all", "pending", "completed", "void"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs transition",
                  filter === f ? "border-accent/40 bg-accent/10 text-accent" : "border-line text-muted hover:text-text",
                )}
              >
                {f === "all" ? "All" : STATUS_LABEL[f]}
              </button>
            ))}
          </div>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={Gift}>Nothing here yet.</EmptyState>
        ) : (
          rows.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3.5 text-sm last:border-b-0">
              <div className="min-w-[10rem] flex-1">
                <div className="font-semibold">{r.referred_name || fmtPhone(r.referred_phone)}</div>
                <button onClick={() => setCustomerPhone(r.referrer_phone)} className="text-xs text-muted hover:text-text">
                  referred by {r.referrer_name || fmtPhone(r.referrer_phone)}
                </button>
              </div>
              <Chip status={r.status} />
              <div className="text-xs text-muted">
                {r.source === "admin" ? "Added by staff" : r.source === "code" ? "Typed code" : "Link"} · {fmtDate(r.created_at, shop.timezone)}
              </div>
              <div className="w-28 text-right text-xs text-muted">
                {r.status === "completed" ? (
                  <>
                    {money(r.revenue_cents ?? 0)} paid
                    <br />
                    {money(r.discount_cents)} off
                  </>
                ) : r.status === "pending" ? (
                  <>{money(r.discount_cents)} off promised</>
                ) : (
                  r.void_reason
                )}
              </div>
              {r.status === "pending" && (
                <div className="flex gap-2">
                  <Button size="sm" variant="accent-soft" onClick={() => setCompleting(r)}>
                    <Check className="size-3.5" /> Completed
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setVoiding(r)} disabled={!r.referred_lead_id}>
                    Void
                  </Button>
                </div>
              )}
            </div>
          ))
        )}
      </section>

      <ImportPastCustomers onDone={load} onOpen={setCustomerPhone} />

      <CustomerModal phone={customerPhone} onClose={() => setCustomerPhone(null)} />
      <CompleteModal
        row={completing}
        onClose={() => setCompleting(null)}
        onDone={async () => {
          setCompleting(null);
          await load();
          await refresh();
        }}
      />
      <CreditModal open={crediting} onClose={() => setCrediting(false)} onDone={load} />
      <ConfirmDialog
        open={!!voiding}
        title="Void this referral?"
        confirmLabel="Void referral"
        danger
        busy={busy}
        onConfirm={() => void doVoid()}
        onCancel={() => setVoiding(null)}
      >
        {voiding && (
          <>
            {voiding.referred_name || fmtPhone(voiding.referred_phone)} won’t count as a referral from{" "}
            {voiding.referrer_name || fmtPhone(voiding.referrer_phone)}. Use this if the booking fell through. They can be credited again later.
          </>
        )}
      </ConfirmDialog>
    </div>
  );
}

// ─── Search existing customers (name or phone) ───────────────────────────────
function CustomerSearch({ onPick }: { onPick: (c: CustomerHit) => void }) {
  const { shop } = useDashboard();
  const [term, setTerm] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const t = term.trim();
    if (t.length < 2) return;
    let cancelled = false;
    const id = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchReferralCustomers(shop.adminSecret, t);
        if (!cancelled) {
          setHits(res);
          setFailed(false);
        }
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [term, shop.adminSecret]);

  const active = term.trim().length >= 2;
  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
        <input
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          className={cn(inputCls, "pl-10")}
          placeholder="Search customers by name or phone"
          aria-label="Search customers"
        />
      </div>
      {active && (
        <div className="mt-2 overflow-hidden rounded-xl border border-line">
          {failed ? (
            <div className="px-4 py-3 text-sm text-danger">Search failed. Try again.</div>
          ) : searching && hits.length === 0 ? (
            <div className="px-4 py-3 text-sm text-muted">Searching…</div>
          ) : hits.length === 0 ? (
            <div className="px-4 py-3 text-sm text-muted">No customers found. Only people who paid a deposit or finished a job have referral links.</div>
          ) : (
            hits.map((h) => (
              <button
                key={h.phone}
                onClick={() => onPick(h)}
                className="flex w-full items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-left text-sm transition last:border-b-0 hover:bg-text/[0.03]"
              >
                <span className="truncate font-semibold">{h.name || "Customer"}</span>
                <span className="text-muted">{fmtPhone(h.phone)}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ─── QR code (drawn locally; the link never leaves the browser) ──────────────
function qrPath(text: string): { n: number; d: string } {
  const { data } = encode(text, { ecc: "M", border: 2 });
  let d = "";
  data.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x} ${y}h1v1h-1z`; }));
  return { n: data.length, d };
}

function QrCode({ text, size = 176 }: { text: string; size?: number }) {
  const { n, d } = useMemo(() => qrPath(text), [text]);
  return (
    <svg viewBox={`0 0 ${n} ${n}`} width={size} height={size} shapeRendering="crispEdges" role="img" aria-label="QR code for the referral link" className="rounded-lg">
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}

function downloadQr(text: string, filename: string) {
  const { n, d } = qrPath(text);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="1024" height="1024" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── One customer: code, link, QR, history ───────────────────────────────────
function CustomerModal({ phone, onClose }: { phone: string | null; onClose: () => void }) {
  return (
    <Modal open={!!phone} onClose={onClose} title="Customer referrals" size="md">
      {phone && <CustomerBody phone={phone} />}
    </Modal>
  );
}

function CustomerBody({ phone }: { phone: string }) {
  const { shop } = useDashboard();
  const toast = useToast();
  const [c, setC] = useState<ReferralCustomer | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getReferralCustomer(shop.adminSecret, phone)
      .then((r) => !cancelled && setC(r))
      .catch((e) => !cancelled && setError(errMsg(e, "Couldn’t load this customer")));
    return () => {
      cancelled = true;
    };
  }, [phone, shop.adminSecret]);

  if (error) return <Notice>{error}</Notice>;
  if (!c) return <Spinner />;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(c.link ?? "");
      toast("Link copied");
    } catch {
      toast("Couldn’t copy. Select the link and copy it manually.", "error");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="text-lg font-semibold">{c.name || "Customer"}</div>
        <div className="text-sm text-muted">{fmtPhone(c.phone)}</div>
      </div>

      {c.code && c.link ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-line bg-surface2 p-5 sm:flex-row sm:items-start">
          <QrCode text={c.link} />
          <div className="min-w-0 flex-1 space-y-3 text-center sm:text-left">
            <div>
              <div className={labelCls}>Referral code</div>
              <div className="font-mono text-2xl tracking-[0.2em]">{c.code}</div>
            </div>
            <div className="text-xs break-all text-muted">{c.link}</div>
            <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
              <Button size="sm" variant="primary" onClick={() => void copy()}>
                <Copy className="size-3.5" /> Copy link
              </Button>
              {typeof navigator !== "undefined" && "share" in navigator && (
                <Button size="sm" onClick={() => void navigator.share({ url: c.link ?? "" }).catch(() => undefined)}>
                  <Share2 className="size-3.5" /> Share
                </Button>
              )}
              <Button size="sm" onClick={() => downloadQr(c.link ?? "", `referral-${c.code}.svg`)}>
                <Download className="size-3.5" /> QR image
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <Notice>This person isn’t a customer yet (no paid deposit or finished job), so they don’t have a referral link.</Notice>
      )}

      {c.referred_by && (
        <div className="text-sm text-muted">
          Was referred by <span className="text-text">{c.referred_by.referrer_name || fmtPhone(c.referred_by.referrer_phone)}</span> <Chip status={c.referred_by.status} />
        </div>
      )}

      <div>
        <div className={labelCls}>Friends they referred ({c.made.filter((r) => r.status !== "void").length})</div>
        {c.made.length === 0 ? (
          <div className="text-sm text-muted">None yet.</div>
        ) : (
          <ul className="overflow-hidden rounded-xl border border-line">
            {c.made.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-sm last:border-b-0">
                <span className="truncate">{r.referred_name || fmtPhone(r.referred_phone)}</span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                  {r.status === "completed" && money(r.revenue_cents ?? 0)}
                  <Chip status={r.status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ─── Mark a referred job completed + paid ────────────────────────────────────
function CompleteModal({ row, onClose, onDone }: { row: ReferralRow | null; onClose: () => void; onDone: () => Promise<void> }) {
  return (
    <Modal open={!!row} onClose={onClose} title="Job completed" subtitle="This is what makes the referral count" size="sm">
      {row && <CompleteBody row={row} onDone={onDone} />}
    </Modal>
  );
}

function CompleteBody({ row, onDone }: { row: ReferralRow; onDone: () => Promise<void> }) {
  const { shop, leads } = useDashboard();
  const toast = useToast();
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const leadId = row.referred_lead_id ?? leads.find((l: Lead) => last10(l.lead_phone) === row.referred_phone)?.id ?? null;
  const value = Number(amount);
  const valid = Number.isFinite(value) && value > 0;

  const submit = async () => {
    if (!leadId || !valid) return;
    setBusy(true);
    try {
      const res = await completeAppointment(shop.adminSecret, leadId, value);
      toast(res.referral_counted ? "Referral counted" : "Marked completed");
      await onDone();
    } catch (e) {
      toast(errMsg(e, "Couldn’t mark this completed"), "error");
      setBusy(false);
    }
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className="text-sm text-muted">
        {row.referred_name || fmtPhone(row.referred_phone)} was referred by {row.referrer_name || fmtPhone(row.referrer_phone)}.
      </p>
      <div>
        <label htmlFor="ref-amount" className={labelCls}>
          Total paid ($)
        </label>
        <input
          id="ref-amount"
          inputMode="decimal"
          autoFocus
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
          className={inputCls}
          placeholder="279"
        />
        <p className="mt-1.5 text-xs text-muted">Everything the customer paid for the job, including the $20 deposit, after the referral discount.</p>
      </div>
      {!leadId && <Notice>Couldn’t find this customer’s booking, so it can’t be completed from here.</Notice>}
      <Button type="submit" variant="primary" className="w-full" disabled={busy || !valid || !leadId}>
        {busy ? "Saving…" : "Mark completed & paid"}
      </Button>
    </form>
  );
}

// ─── Manually credit a referral ──────────────────────────────────────────────
function CreditModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => Promise<void> }) {
  return (
    <Modal open={open} onClose={onClose} title="Credit a referral" subtitle="For a friend who booked without using the link" size="md">
      {open && <CreditBody onClose={onClose} onDone={onDone} />}
    </Modal>
  );
}

function CreditBody({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const { shop, leads, refresh } = useDashboard();
  const toast = useToast();
  const [referrer, setReferrer] = useState<CustomerHit | null>(null);
  const [term, setTerm] = useState("");
  const [lead, setLead] = useState<Lead | null>(null);
  const [newFriend, setNewFriend] = useState(false);
  const [friendName, setFriendName] = useState("");
  const [friendPhone, setFriendPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const friendReady = friendName.trim().length > 1 && last10(friendPhone).length === 10;
  const ready = !!referrer && (newFriend ? friendReady : !!lead);

  const matches = useMemo(() => {
    const t = term.trim().toLowerCase();
    const digits = t.replace(/\D/g, "");
    if (t.length < 2) return [];
    return leads
      .filter((l) => (l.lead_name ?? "").toLowerCase().includes(t) || (digits.length >= 3 && last10(l.lead_phone).includes(digits)))
      .slice(0, 8);
  }, [leads, term]);

  const submit = async () => {
    if (!referrer || !ready) return;
    setBusy(true);
    setError(null);
    try {
      await attributeReferral(
        shop.adminSecret,
        referrer.phone,
        newFriend ? { friend: { name: friendName.trim(), phone: friendPhone } } : { leadId: lead!.id },
      );
      toast("Referral credited");
      await onDone();
      await refresh();
      onClose();
    } catch (e) {
      setError(errMsg(e, "Couldn’t credit this referral"));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <div className={labelCls}>1. Who referred them?</div>
        {referrer ? (
          <div className="flex items-center justify-between rounded-xl border border-accent/30 bg-accent/10 px-4 py-2.5 text-sm">
            <span className="font-semibold">
              {referrer.name || "Customer"} <span className="font-normal text-muted">{fmtPhone(referrer.phone)}</span>
            </span>
            <button onClick={() => setReferrer(null)} className="text-xs text-muted hover:text-text">
              Change
            </button>
          </div>
        ) : (
          <CustomerSearch onPick={setReferrer} />
        )}
      </div>

      <div>
        <div className={labelCls}>2. Who is the friend?</div>
        {newFriend ? (
          <div className="space-y-2.5">
            <input value={friendName} onChange={(e) => setFriendName(e.target.value)} className={inputCls} placeholder="Friend’s name" aria-label="Friend’s name" />
            <input
              value={friendPhone}
              onChange={(e) => setFriendPhone(e.target.value)}
              className={inputCls}
              type="tel"
              inputMode="tel"
              placeholder="Friend’s phone number"
              aria-label="Friend’s phone number"
            />
            <p className="text-xs text-muted">We’ll add them as a lead. No text is sent to them.</p>
            <button onClick={() => setNewFriend(false)} className="text-xs text-muted hover:text-text">
              ← Pick from existing leads instead
            </button>
          </div>
        ) : lead ? (
          <div className="flex items-center justify-between rounded-xl border border-accent/30 bg-accent/10 px-4 py-2.5 text-sm">
            <span className="font-semibold">
              {lead.lead_name || "Lead"} <span className="font-normal text-muted">{fmtPhone(lead.lead_phone)}</span>
            </span>
            <button onClick={() => setLead(null)} className="text-xs text-muted hover:text-text">
              Change
            </button>
          </div>
        ) : (
          <>
            <input value={term} onChange={(e) => setTerm(e.target.value)} className={inputCls} placeholder="Search leads by name or phone" aria-label="Search leads" />
            {matches.length > 0 && (
              <div className="mt-2 overflow-hidden rounded-xl border border-line">
                {matches.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => setLead(l)}
                    className="flex w-full items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-left text-sm transition last:border-b-0 hover:bg-text/[0.03]"
                  >
                    <span className="truncate font-semibold">{l.lead_name || "Lead"}</span>
                    <span className="text-muted">{fmtPhone(l.lead_phone)}</span>
                  </button>
                ))}
              </div>
            )}
            <button onClick={() => setNewFriend(true)} className="mt-2.5 text-sm text-accent hover:underline">
              Not in the list? Add them by name and phone
            </button>
          </>
        )}
      </div>

      {error && <Notice>{error}</Notice>}
      <Button variant="primary" className="w-full" disabled={busy || !ready} onClick={() => void submit()}>
        {busy ? "Saving…" : "Credit referral"}
      </Button>
      <p className="text-xs text-muted">
        The friend must be a first-time customer and can’t be the referrer. Each person can only be credited once.
      </p>
    </div>
  );
}

// ─── Customers from before this system (they can refer friends) ──────────────
function ImportPastCustomers({ onDone, onOpen }: { onDone: () => Promise<void>; onOpen: (phone: string) => void }) {
  const { shop } = useDashboard();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<PastCustomer[] | null>(null);
  const [removing, setRemoving] = useState<PastCustomer | null>(null);

  const loadList = useCallback(async () => {
    try {
      setList(await listPastCustomers(shop.adminSecret));
    } catch {
      setList([]);
    }
  }, [shop.adminSecret]);

  useEffect(() => {
    if (!open || list) return;
    let cancelled = false;
    listPastCustomers(shop.adminSecret)
      .then((l) => !cancelled && setList(l))
      .catch(() => !cancelled && setList([]));
    return () => {
      cancelled = true;
    };
  }, [open, list, shop.adminSecret]);

  const parse = () =>
    text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const phone = line.match(/\+?\d[\d\s().-]{8,}\d/)?.[0] ?? "";
        return { phone, name: line.replace(phone, "").replace(/[,;\t]+/g, " ").trim() };
      })
      .filter((r) => r.phone);

  const submit = async () => {
    const rows = parse();
    if (rows.length === 0) return;
    setBusy(true);
    try {
      const res = await importReferralCustomers(shop.adminSecret, rows);
      toast(
        res.added
          ? `${res.added} past customer${res.added === 1 ? "" : "s"} added. They can refer friends now — see the list below.`
          : "Nothing new added (already listed, or the number wasn’t valid).",
      );
      setText("");
      await loadList();
      await onDone();
    } catch (e) {
      toast(errMsg(e, "Import failed"), "error");
    } finally {
      setBusy(false);
    }
  };

  const doRemove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await removePastCustomer(shop.adminSecret, removing.phone);
      toast(`${removing.name || fmtPhone(removing.phone)} removed`);
      setRemoving(null);
      await loadList();
      await onDone();
    } catch (e) {
      toast(errMsg(e, "Couldn’t remove them"), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={cardCls}>
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-5 py-3 text-left" aria-expanded={open}>
        <span className="text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">Past customers (from before ShopDesk)</span>
        <ChevronDown className={cn("size-4 text-muted transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-4 border-t border-line p-5">
          <p className="text-sm text-muted">
            Add people who were <span className="text-text">already your customers</span> so they get a referral link of their own. They also won’t count as new if they book again.
          </p>
          <div className="rounded-xl border border-accent/25 bg-accent/10 px-4 py-3 text-sm">
            <span className="font-semibold">Adding someone a customer referred?</span> Don’t add them here, or they’d lose the $20 discount. Use{" "}
            <span className="font-semibold">Credit a referral manually</span> above instead.
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            className={cn(inputCls, "font-mono text-sm")}
            placeholder={"Mike Smith 713-555-0100\nAna Lopez, (832) 555-0111"}
            aria-label="Past customers, one per line"
          />
          <Button variant="primary" disabled={busy || parse().length === 0} onClick={() => void submit()}>
            {busy ? "Working…" : `Add ${parse().length || ""} past customer${parse().length === 1 ? "" : "s"}`}
          </Button>

          <div>
            <div className={labelCls}>Added so far ({list?.length ?? "…"})</div>
            {list && list.length === 0 ? (
              <div className="text-sm text-muted">No past customers added yet.</div>
            ) : (
              <ul className="overflow-hidden rounded-xl border border-line">
                {(list ?? []).map((c) => (
                  <li key={c.phone} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line px-4 py-2.5 text-sm last:border-b-0">
                    <span className="min-w-[8rem] flex-1 truncate">
                      <span className="font-semibold">{c.name || "Customer"}</span> <span className="text-muted">{fmtPhone(c.phone)}</span>
                    </span>
                    <span className="font-mono text-xs tracking-widest text-muted">{c.code}</span>
                    <span className="text-xs text-muted">{c.referrals} referred</span>
                    <Button size="sm" onClick={() => onOpen(c.phone)}>
                      Link
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => setRemoving(c)}>
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      <ConfirmDialog
        open={!!removing}
        title="Remove this past customer?"
        confirmLabel="Remove"
        danger
        busy={busy}
        onConfirm={() => void doRemove()}
        onCancel={() => setRemoving(null)}
      >
        {removing && (
          <>
            {removing.name || fmtPhone(removing.phone)} will no longer count as an existing customer, so they’d qualify as new again.
            {removing.referrals > 0 ? " Their link keeps working because they’ve already referred people." : " Their referral link stops working."}
          </>
        )}
      </ConfirmDialog>
    </section>
  );
}
