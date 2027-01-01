"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";
import { requireUserForAction } from "@/lib/dal";
import { normalizePhone, PHONE_ERROR } from "@/lib/phone";
import { alertOwnerOfPhone } from "@/server/host-alerts";

export type PhoneState = { ok?: boolean; error?: string } | undefined;

/** Save the signed-in person's own phone number. With `next`, go there afterwards (the one time ask). */
export async function savePhoneAction(_prev: PhoneState, formData: FormData): Promise<PhoneState> {
  const me = await requireUserForAction();
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  if (!phone) return { error: PHONE_ERROR };
  await db.update(userTable).set({ phone }).where(eq(userTable.id, me.id));
  if (!me.phone) await alertOwnerOfPhone({ id: me.id, name: me.name, email: me.email, phone });
  const next = String(formData.get("next") ?? "");
  if (next) redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
  refresh();
  return { ok: true };
}
