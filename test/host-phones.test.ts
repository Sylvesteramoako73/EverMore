import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { celebration, fund, planPayment, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { listHosts } from "@/server/admin";
import { makeCelebration, makeUser } from "./helpers";

describe("normalizePhone", () => {
  it("accepts Ghana numbers however they are typed", () => {
    for (const input of ["0241234567", "024 123 4567", "241234567", "233241234567", "+233 24 123 4567", "+233 024 123 4567", "00233241234567", "055-123-4567"]) {
      expect(normalizePhone(input), input).toMatch(/^\+233\d{9}$/);
    }
    expect(normalizePhone("0241234567")).toBe("+233241234567");
  });
  it("accepts other countries only with + and a country code", () => {
    expect(normalizePhone("+44 7700 900123")).toBe("+447700900123");
    expect(normalizePhone("7700900123")).toBeNull();
  });
  it("rejects what is not a phone number", () => {
    for (const input of ["", "12345", "024123456", "abc", "0141234567", "+1"]) expect(normalizePhone(input), input).toBeNull();
  });
  it("shows Ghana numbers the local way", () => {
    expect(formatPhone("+233241234567")).toBe("024 123 4567");
    expect(formatPhone("+447700900123")).toBe("+447700900123");
  });
});

describe("sign up", () => {
  const signUp = (body: Record<string, string>) =>
    auth.api.signUpEmail({ body: { name: "Esi Owusu", email: `${crypto.randomUUID()}@test.dev`, password: "a long enough password", ...body } as never });

  it("saves the phone in +233 form", async () => {
    const res = await signUp({ phone: "024 123 4567" });
    const [row] = await db.select({ phone: user.phone }).from(user).where(eq(user.id, res.user.id));
    expect(row.phone).toBe("+233241234567");
  });
  it("emails the admin the new host's name and number", async () => {
    const admin = await makeUser("Owner");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, admin.id));
    const { readdir, readFile } = await import("node:fs/promises");
    const before = new Set(await readdir("data/outbox").catch(() => []));
    await signUp({ name: "Yaa Asantewaa", phone: "0551112999" });
    const added = await Promise.all((await readdir("data/outbox")).filter((f) => !before.has(f)).map(async (f) => JSON.parse(await readFile(`data/outbox/${f}`, "utf8"))));
    const toAdmin = added.filter((m) => m.to === admin.email);
    expect(toAdmin).toHaveLength(1);
    const mail = toAdmin[0];
    expect(mail.subject).toBe("New EverMore host: Yaa Asantewaa");
    expect(mail.text).toContain("Phone: 055 111 2999");
  });
  it("refuses an email sign up without a phone, or with a wrong one", async () => {
    await expect(signUp({})).rejects.toThrow(/phone/i);
    await expect(signUp({ phone: "12345" })).rejects.toThrow(/valid phone/i);
  });
});

describe("listHosts", () => {
  it("shows the host's own number first, then numbers from their page", async () => {
    const { owner, celebration: c } = await makeCelebration();
    await db.update(user).set({ phone: "+233201111111" }).where(eq(user.id, owner.id));
    await db.update(celebration).set({ contactPhone: "0542222222", contactName: "Ama" }).where(eq(celebration.id, c.id));
    const { rows } = await listHosts(owner.email);
    expect(rows[0].numbers.map((n) => [n.phone, n.own])).toEqual([["+233201111111", true], ["+233542222222", false]]);
    expect(rows[0].numbers[1].source).toBe("Page contact (Ama)");
  });

  it("finds numbers for older accounts from gift and payout details", async () => {
    const { owner, celebration: c } = await makeCelebration();
    await db.insert(fund).values({ celebrationId: c.id, title: "Gifts", momoNumber: "0593333333", momoName: "Kofi B" });
    const { rows } = await listHosts(owner.email);
    expect(rows[0].numbers).toEqual([{ phone: "+233593333333", source: "Gift MoMo (Kofi B)", own: false }]);

    const lone = await makeUser("No Number");
    await db.update(user).set({ momoNumber: "0244444444" }).where(eq(user.id, lone.id));
    const found = await listHosts(lone.email);
    expect(found.rows[0].numbers[0]).toMatchObject({ phone: "+233244444444", source: "Referral payout MoMo" });
  });

  it("filters, searches by phone and knows who paid", async () => {
    const { owner, celebration: c } = await makeCelebration();
    await db.update(user).set({ phone: "+233265555555" }).where(eq(user.id, owner.id));
    await db.insert(planPayment).values({ celebrationId: c.id, userId: owner.id, amountMinor: 6900, reference: crypto.randomUUID(), status: "paid" });
    const none = await makeUser("Nobody Yet");

    expect((await listHosts("026 555")).rows.map((r) => r.id)).toEqual([owner.id]);
    expect((await listHosts(owner.email, "paid")).rows).toHaveLength(1);
    expect((await listHosts(owner.email, "not-paid")).rows).toHaveLength(0);
    const noNumber = await listHosts(none.email, "no-number");
    expect(noNumber.rows.map((r) => r.id)).toEqual([none.id]);
    expect(noNumber.counts["with-number"]).toBe(0);
  });
});
