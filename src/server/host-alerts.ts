import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { sendEmail } from "@/lib/email/send";
import { emails } from "@/lib/email/templates";
import { appUrl } from "@/lib/env";
import { formatPhone } from "@/lib/phone";

type Host = { id: string; name: string; email: string; phone: string | null };

/** Everyone who should hear about new hosts: the admin accounts (the EverMore owner). */
async function ownerEmails(exceptId: string) {
  const rows = await db.select({ id: user.id, email: user.email }).from(user).where(and(eq(user.role, "admin"), isNull(user.suspendedAt)));
  return rows.filter((r) => r.id !== exceptId).map((r) => r.email);
}

/**
 * Email the owner when someone signs up. Never breaks sign up: failures are only logged.
 * The number goes only to admin accounts; it is never shown on a page.
 */
export async function alertOwnerOfSignup(host: Host) {
  try {
    const to = await ownerEmails(host.id);
    const details = { name: host.name, email: host.email, phone: formatPhone(host.phone) };
    await Promise.all(to.map((email) => sendEmail(emails.ownerNewHost(email, details, appUrl("/admin/users")))));
  } catch (error) {
    console.error("[alerts] new host alert failed", error);
  }
}

/** Email the owner when a host who had no number (Google sign ups, older accounts) adds one. */
export async function alertOwnerOfPhone(host: Host & { phone: string }) {
  try {
    const to = await ownerEmails(host.id);
    const details = { name: host.name, email: host.email, phone: formatPhone(host.phone) };
    await Promise.all(to.map((email) => sendEmail(emails.ownerHostPhone(email, details, appUrl("/admin/users")))));
  } catch (error) {
    console.error("[alerts] host phone alert failed", error);
  }
}
