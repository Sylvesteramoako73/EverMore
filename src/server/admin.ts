import "server-only";
import { and, count, desc, eq, gte, ilike, isNotNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { COMPLIMENTARY_PLAN, isPaidPlan } from "@/lib/plans";
import { auditLog, celebration, celebrationMember, contentReport, gift, guestbookEntry, pageViewDaily, rsvp, session, user } from "@/db/schema";

// Platform-wide queries for the owner's admin area. Every caller must check requireAdmin() first.

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

export async function platformStats() {
  const since30 = daysAgo(30).toISOString().slice(0, 10);
  const [[users], [users7], [users30], pages, [rsvps], [gifts], [views], [openReports], [suspended]] = await Promise.all([
    db.select({ n: count() }).from(user),
    db.select({ n: count() }).from(user).where(gte(user.createdAt, daysAgo(7))),
    db.select({ n: count() }).from(user).where(gte(user.createdAt, daysAgo(30))),
    db.select({ status: celebration.status, kind: celebration.kind, n: count() }).from(celebration).groupBy(celebration.status, celebration.kind),
    db.select({ n: count() }).from(rsvp),
    db
      .select({ n: count(), total: sql<number>`coalesce(sum(${gift.amountMinor}), 0)`.mapWith(Number) })
      .from(gift)
      .where(eq(gift.status, "confirmed")),
    db.select({ n: sql<number>`coalesce(sum(${pageViewDaily.views}), 0)`.mapWith(Number) }).from(pageViewDaily).where(gte(pageViewDaily.day, since30)),
    db.select({ n: count() }).from(contentReport).where(eq(contentReport.status, "open")),
    db.select({ n: count() }).from(user).where(isNotNull(user.suspendedAt)),
  ]);
  const byStatus = { draft: 0, published: 0, archived: 0 } as Record<string, number>;
  const byKind: Record<string, number> = {};
  for (const p of pages) {
    byStatus[p.status] = (byStatus[p.status] ?? 0) + p.n;
    byKind[p.kind] = (byKind[p.kind] ?? 0) + p.n;
  }
  return {
    users: users.n,
    newUsers7: users7.n,
    newUsers30: users30.n,
    suspended: suspended.n,
    pages: byStatus,
    totalPages: Object.values(byStatus).reduce((a, b) => a + b, 0),
    byKind,
    rsvps: rsvps.n,
    gifts: gifts.n,
    giftTotal: gifts.total,
    views30: views.n,
    openReports: openReports.n,
  };
}

export async function listUsers(query = "", limit = 100) {
  const q = query.trim();
  const where = q ? or(ilike(user.email, `%${escapeLike(q)}%`), ilike(user.name, `%${escapeLike(q)}%`)) : undefined;
  return db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
      suspendedAt: user.suspendedAt,
      createdAt: user.createdAt,
      pages: sql<number>`(SELECT count(*) FROM celebration_member cm WHERE cm.user_id = "user"."id")`.mapWith(Number),
    })
    .from(user)
    .where(where)
    .orderBy(desc(user.createdAt))
    .limit(limit);
}

export async function listAllCelebrations(query = "", limit = 100) {
  const q = query.trim();
  const where = q ? or(ilike(celebration.title, `%${escapeLike(q)}%`), ilike(celebration.slug, `%${escapeLike(q)}%`)) : undefined;
  const rows = await db
    .select({
      id: celebration.id,
      title: celebration.title,
      slug: celebration.slug,
      kind: celebration.kind,
      status: celebration.status,
      visibility: celebration.visibility,
      themeId: celebration.themeId,
      plan: celebration.plan,
      createdAt: celebration.createdAt,
      ownerName: user.name,
      ownerEmail: user.email,
      rsvps: sql<number>`(SELECT count(*) FROM rsvp r WHERE r.celebration_id = "celebration"."id")`.mapWith(Number),
      views: sql<number>`(SELECT coalesce(sum(v.views), 0) FROM page_view_daily v WHERE v.celebration_id = "celebration"."id")`.mapWith(Number),
    })
    .from(celebration)
    .leftJoin(celebrationMember, and(eq(celebrationMember.celebrationId, celebration.id), eq(celebrationMember.role, "owner")))
    .leftJoin(user, eq(user.id, celebrationMember.userId))
    .where(where)
    .orderBy(desc(celebration.createdAt))
    .limit(limit);
  return rows;
}

export function listReports(status: "open" | "resolved" | "dismissed" = "open") {
  return db
    .select({
      id: contentReport.id,
      reason: contentReport.reason,
      createdAt: contentReport.createdAt,
      status: contentReport.status,
      entryId: guestbookEntry.id,
      entryName: guestbookEntry.name,
      entryMessage: guestbookEntry.message,
      entryStatus: guestbookEntry.status,
      celebrationTitle: celebration.title,
      slug: celebration.slug,
    })
    .from(contentReport)
    .innerJoin(celebration, eq(celebration.id, contentReport.celebrationId))
    .leftJoin(guestbookEntry, eq(guestbookEntry.id, contentReport.guestbookEntryId))
    .where(eq(contentReport.status, status))
    .orderBy(desc(contentReport.createdAt))
    .limit(200);
}

export function recentActivity(limit = 100) {
  return db
    .select({
      id: auditLog.id,
      action: auditLog.action,
      targetType: auditLog.targetType,
      targetId: auditLog.targetId,
      createdAt: auditLog.createdAt,
      actorName: user.name,
      actorEmail: user.email,
      celebrationTitle: celebration.title,
    })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorUserId))
    .leftJoin(celebration, eq(celebration.id, auditLog.celebrationId))
    .orderBy(desc(auditLog.createdAt))
    .limit(limit);
}

/** Suspend (or restore) an account. Suspending also signs them out everywhere. Admins can't be suspended here. */
export async function setUserSuspended(userId: string, suspended: boolean) {
  const [row] = await db
    .update(user)
    .set({ suspendedAt: suspended ? new Date() : null })
    .where(and(eq(user.id, userId), eq(user.role, "user")))
    .returning({ id: user.id });
  if (row && suspended) await db.delete(session).where(eq(session.userId, userId));
  return Boolean(row);
}

/** Take a page down (archived: no longer public) or let the owner publish it again (back to draft). */
export async function setCelebrationTakenDown(celebrationId: string, takenDown: boolean) {
  const rows = await db
    .update(celebration)
    .set({ status: takenDown ? "archived" : "draft" })
    .where(and(eq(celebration.id, celebrationId), takenDown ? undefined : eq(celebration.status, "archived")))
    .returning({ id: celebration.id });
  return rows.length > 0;
}

/** Close a report, hiding the reported message if asked. */
export async function resolveReport(reportId: string, adminId: string, hideMessage: boolean) {
  return db.transaction(async (tx) => {
    const [r] = await tx
      .update(contentReport)
      .set({ status: hideMessage ? "resolved" : "dismissed", resolvedBy: adminId })
      .where(and(eq(contentReport.id, reportId), eq(contentReport.status, "open")))
      .returning({ entryId: contentReport.guestbookEntryId, celebrationId: contentReport.celebrationId });
    if (!r) return null;
    if (hideMessage && r.entryId) await tx.update(guestbookEntry).set({ status: "hidden" }).where(eq(guestbookEntry.id, r.entryId));
    // Other open reports about the same message are settled the same way.
    if (r.entryId)
      await tx
        .update(contentReport)
        .set({ status: hideMessage ? "resolved" : "dismissed", resolvedBy: adminId })
        .where(and(eq(contentReport.guestbookEntryId, r.entryId), eq(contentReport.status, "open")));
    return r;
  });
}


/**
 * Approve a page to go live without payment. The page is marked as complimentary (treated as paid)
 * and published. Taken down pages are not touched: restore them first.
 */
export async function approvePageFree(celebrationId: string) {
  const rows = await db
    .update(celebration)
    .set({
      plan: COMPLIMENTARY_PLAN,
      status: "published",
      publishedAt: sql`coalesce(${celebration.publishedAt}, now())`,
      onboardingCompletedAt: sql`coalesce(${celebration.onboardingCompletedAt}, now())`,
    })
    .where(and(eq(celebration.id, celebrationId), ne(celebration.status, "archived")))
    .returning({ id: celebration.id });
  return rows.length > 0;
}

/** Remove free access: the page goes back to needing payment (and reads as a draft until paid when charging is on). */
export async function revokeFreeAccess(celebrationId: string) {
  const rows = await db
    .update(celebration)
    .set({ plan: "free" })
    .where(and(eq(celebration.id, celebrationId), eq(celebration.plan, COMPLIMENTARY_PLAN)))
    .returning({ id: celebration.id });
  return rows.length > 0;
}

// ─────────────────────────────────────────────── Hosts and their phone numbers

export type HostFilter = "all" | "with-number" | "no-number" | "paid" | "not-paid";
export const HOST_FILTERS: { id: HostFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "with-number", label: "Has a number" },
  { id: "no-number", label: "No number yet" },
  { id: "paid", label: "Paid" },
  { id: "not-paid", label: "Not paid yet" },
];

/** A number we hold for a host and where it came from. Only `own` is certainly the host's own phone. */
export type HostNumber = { phone: string; source: string; own: boolean };

export type HostRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  emailVerified: boolean;
  suspendedAt: Date | null;
  createdAt: Date;
  lastActiveAt: Date | null;
  pages: number;
  published: number;
  paid: boolean;
  /** Best number first: the host's own phone, then numbers from their payout, page and gift details. */
  numbers: HostNumber[];
};

/**
 * Every account with the numbers we hold for it, newest first. Numbers are pulled from the host's own
 * phone (asked at sign up), the referral payout MoMo, and the pages they own (contact phone, gift MoMo,
 * RSVP contacts), so older accounts still show something to call.
 */
export async function listHosts(query = "", filter: HostFilter = "all"): Promise<{ rows: HostRow[]; counts: Record<HostFilter, number> }> {
  const users = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
      suspendedAt: user.suspendedAt,
      createdAt: user.createdAt,
      phone: user.phone,
      momoNumber: user.momoNumber,
      lastActiveAt: sql<Date | null>`(SELECT max(s.updated_at) FROM session s WHERE s.user_id = "user"."id")`,
    })
    .from(user)
    .orderBy(desc(user.createdAt))
    .limit(5000);

  const owned = await db.execute<{
    user_id: string; status: string; plan: string; contact_name: string; contact_phone: string; rsvp_contacts: { name?: string; phone?: string }[] | null; fund_numbers: { number: string; name: string }[] | null;
  }>(sql`
    SELECT cm.user_id, c.status, c.plan, c.contact_name, c.contact_phone, c.rsvp_contacts,
      (SELECT coalesce(json_agg(json_build_object('number', f.momo_number, 'name', f.momo_name)), '[]'::json)
         FROM fund f WHERE f.celebration_id = c.id AND f.momo_number <> '') AS fund_numbers
    FROM celebration_member cm JOIN celebration c ON c.id = cm.celebration_id
    WHERE cm.role = 'owner'`);
  const paidBy = await db.execute<{ user_id: string }>(sql`SELECT DISTINCT user_id FROM plan_payment WHERE status = 'paid' AND user_id IS NOT NULL`);
  const paidUsers = new Set(paidBy.rows.map((r) => r.user_id));

  const pagesOf = new Map<string, typeof owned.rows>();
  for (const r of owned.rows) pagesOf.set(r.user_id, [...(pagesOf.get(r.user_id) ?? []), r]);

  const rows: HostRow[] = users.map((u) => {
    const pages = pagesOf.get(u.id) ?? [];
    const numbers: HostNumber[] = [];
    const add = (raw: string | null | undefined, source: string, own = false) => {
      const n = normalizePhone(raw);
      if (n && !numbers.some((x) => x.phone === n)) numbers.push({ phone: n, source, own });
    };
    add(u.phone, "Their own number", true);
    add(u.momoNumber, "Referral payout MoMo");
    for (const p of pages) add(p.contact_phone, p.contact_name ? `Page contact (${p.contact_name})` : "Page contact");
    for (const p of pages) for (const f of p.fund_numbers ?? []) add(f.number, f.name ? `Gift MoMo (${f.name})` : "Gift MoMo");
    for (const p of pages) for (const c of p.rsvp_contacts ?? []) add(c.phone, c.name ? `RSVP contact (${c.name})` : "RSVP contact");
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      emailVerified: u.emailVerified,
      suspendedAt: u.suspendedAt,
      createdAt: u.createdAt,
      lastActiveAt: u.lastActiveAt ? new Date(u.lastActiveAt) : null,
      pages: pages.length,
      published: pages.filter((p) => p.status === "published").length,
      paid: paidUsers.has(u.id) || pages.some((p) => isPaidPlan(p.plan)),
      numbers,
    };
  });

  const matches: Record<HostFilter, (r: HostRow) => boolean> = {
    all: () => true,
    "with-number": (r) => r.numbers.length > 0,
    "no-number": (r) => r.numbers.length === 0,
    paid: (r) => r.paid,
    "not-paid": (r) => !r.paid,
  };
  const q = query.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, "");
  const searched = q
    ? rows.filter((r) =>
        r.name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        (qDigits.length >= 3 && r.numbers.some((n) => n.phone.includes(qDigits) || formatPhone(n.phone).replace(/\D/g, "").includes(qDigits))),
      )
    : rows;
  const counts = Object.fromEntries(HOST_FILTERS.map((f) => [f.id, searched.filter(matches[f.id]).length])) as Record<HostFilter, number>;
  return { rows: searched.filter(matches[filter] ?? matches.all), counts };
}
