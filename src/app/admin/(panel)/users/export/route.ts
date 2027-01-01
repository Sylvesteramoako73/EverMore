import type { NextRequest } from "next/server";
import { csvResponse, toCsv } from "@/lib/csv";
import { requireAdmin } from "@/lib/dal";
import { formatPhone } from "@/lib/phone";
import { HOST_FILTERS, listHosts, type HostFilter } from "@/server/admin";
import { audit } from "@/server/audit";

/** Everyone on the Users page (same search and filter), with their numbers, for calling lists. Admin only. */
export async function GET(request: NextRequest) {
  const admin = await requireAdmin();
  const sp = request.nextUrl.searchParams;
  const q = sp.get("q") ?? "";
  const show = sp.get("show");
  const filter = (HOST_FILTERS.some((f) => f.id === show) ? show : "all") as HostFilter;
  const { rows } = await listHosts(q, filter);
  await audit({ actorUserId: admin.id, action: "admin.users_exported", targetType: "user", targetId: admin.id, metadata: { count: rows.length, filter } });
  const date = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
  return csvResponse(
    `evermore-users-${new Date().toISOString().slice(0, 10)}.csv`,
    toCsv([
      ["Name", "Phone", "Where the number came from", "Other numbers", "Email", "Pages", "Live pages", "Paid", "Joined", "Last seen", "Status"],
      ...rows.map((u) => {
        const [best, ...more] = u.numbers;
        return [
          u.name,
          best ? formatPhone(best.phone) : "",
          best?.source ?? "",
          more.map((n) => `${formatPhone(n.phone)} (${n.source})`).join("; "),
          u.email,
          u.pages,
          u.published,
          u.paid ? "Yes" : "No",
          date(u.createdAt),
          date(u.lastActiveAt),
          u.suspendedAt ? "Suspended" : "Active",
        ];
      }),
    ]),
  );
}
