import { Download, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { suspendUser } from "@/app/actions/admin";
import { SearchBox } from "@/components/admin/nav";
import { ActionButton, CopyButton } from "@/components/dashboard/bits";
import { PageSkeleton } from "@/components/dashboard/skeleton";
import { requireAdmin } from "@/lib/dal";
import { formatPhone } from "@/lib/phone";
import { whatsappTo } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";
import { HOST_FILTERS, listHosts, type HostFilter, type HostNumber, type HostRow } from "@/server/admin";

export const metadata: Metadata = { title: "Users" };

export default function UsersPage(props: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Users {...props} />
    </Suspense>
  );
}

const day = (d: Date | null) =>
  d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra" }) : "";

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

async function Users({ searchParams }: PageProps<"/admin/users">) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const filter = (HOST_FILTERS.some((f) => f.id === sp.show) ? sp.show : "all") as HostFilter;
  const { rows, counts } = await listHosts(q, filter);
  const link = (show: HostFilter) => `/admin/users?${new URLSearchParams({ ...(q ? { q } : {}), ...(show !== "all" ? { show } : {}) })}`;
  const exportHref = `/admin/users/export?${new URLSearchParams({ ...(q ? { q } : {}), ...(filter !== "all" ? { show: filter } : {}) })}`;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl text-navy">Users</h1>
          <p className="mt-1 text-muted-foreground">
            Everyone who has signed up, with the number to reach them on. {counts["with-number"]} of {counts.all} have a number.
          </p>
        </div>
        <a href={exportHref} className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm text-navy ring-1 ring-border hover:bg-navy/5">
          <Download className="h-4 w-4" aria-hidden /> Export CSV
        </a>
      </header>

      <nav aria-label="Filter users" className="flex flex-wrap gap-2">
        {HOST_FILTERS.map((f) => (
          <Link
            key={f.id}
            href={link(f.id)}
            aria-current={filter === f.id ? "page" : undefined}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm ring-1",
              filter === f.id ? "bg-navy text-ivory ring-navy" : "bg-white text-navy ring-border hover:bg-navy/5",
            )}
          >
            {f.label} <span className={filter === f.id ? "text-ivory/70" : "text-muted-foreground"}>{counts[f.id]}</span>
          </Link>
        ))}
      </nav>

      <SearchBox placeholder="Search by name, email or phone" defaultValue={q} />

      {/* Phones and small screens: one card per person, with the call buttons up front. */}
      <ul className="space-y-3 md:hidden">
        {rows.map((u) => (
          <li key={u.id} className="rounded-2xl bg-white p-4 ring-1 ring-border">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-navy">{u.name}<Badges u={u} /></p>
                <p className="truncate text-sm text-muted-foreground">{u.email}</p>
              </div>
              <Status u={u} />
            </div>
            <div className="mt-3"><Numbers u={u} /></div>
            <p className="mt-3 text-xs text-muted-foreground">
              {pagesText(u)} · {u.paid ? "Paid" : "Not paid yet"} · Joined {day(u.createdAt)}
              {u.lastActiveAt ? ` · Last seen ${day(u.lastActiveAt)}` : ""}
            </p>
            <div className="mt-2"><Suspend u={u} meId={me.id} /></div>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl bg-white ring-1 ring-border md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs tracking-wider text-muted-foreground uppercase">
            <tr>
              <th className="p-4">Name</th>
              <th className="p-4">Phone</th>
              <th className="p-4">Pages</th>
              <th className="p-4">Paid</th>
              <th className="p-4">Joined</th>
              <th className="p-4">Status</th>
              <th className="p-4"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border align-top">
            {rows.map((u) => (
              <tr key={u.id}>
                <td className="p-4">
                  <p className="text-navy">{u.name}<Badges u={u} /></p>
                  <p className="text-muted-foreground">{u.email}{!u.emailVerified && <span className="ml-1 text-xs">(unconfirmed)</span>}</p>
                </td>
                <td className="min-w-64 p-4"><Numbers u={u} /></td>
                <td className="p-4 whitespace-nowrap">{pagesText(u)}</td>
                <td className="p-4">{u.paid ? <span className="text-xs font-semibold text-success">Paid</span> : <span className="text-xs text-muted-foreground">Not yet</span>}</td>
                <td className="p-4 whitespace-nowrap text-muted-foreground">
                  {day(u.createdAt)}
                  {u.lastActiveAt && <span className="block text-xs">Last seen {day(u.lastActiveAt)}</span>}
                </td>
                <td className="p-4"><Status u={u} /></td>
                <td className="p-4 text-right"><Suspend u={u} meId={me.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="rounded-2xl bg-white p-8 text-center text-muted-foreground ring-1 ring-border">No users found.</p>}

      <p className="text-xs text-muted-foreground">
        Numbers marked &ldquo;Their own number&rdquo; were given by the person when they signed up. The others come from their page or payout details and may belong to a family member or helper.
        People without a number of their own are asked for one the next time they open their dashboard.
      </p>
    </div>
  );
}

function pagesText(u: HostRow) {
  if (!u.pages) return "No page yet";
  return `${u.pages} page${u.pages === 1 ? "" : "s"}${u.published ? `, ${u.published} live` : ""}`;
}

function Badges({ u }: { u: HostRow }) {
  return u.role === "admin" ? <span className="ml-2 rounded-full bg-navy px-2 py-0.5 text-[0.65rem] text-ivory">admin</span> : null;
}

function Status({ u }: { u: HostRow }) {
  return u.suspendedAt ? (
    <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">Suspended</span>
  ) : (
    <span className="text-xs text-success">Active</span>
  );
}

function Suspend({ u, meId }: { u: HostRow; meId: string }) {
  if (u.id === meId || u.role === "admin") return null;
  return u.suspendedAt ? (
    <ActionButton variant="outline" action={suspendUser.bind(null, u.id, false)}>Restore</ActionButton>
  ) : (
    <ActionButton action={suspendUser.bind(null, u.id, true)} confirm={`Suspend ${u.name}? They'll be signed out and can't sign in until you restore them.`} className="text-destructive">Suspend</ActionButton>
  );
}

function Numbers({ u }: { u: HostRow }) {
  if (!u.numbers.length) return <p className="text-sm text-muted-foreground">No number yet</p>;
  const [best, ...more] = u.numbers;
  return (
    <div className="space-y-1.5">
      <NumberLine n={best} name={u.name} />
      {more.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-champagne-deep">{more.length} more number{more.length === 1 ? "" : "s"}</summary>
          <div className="mt-2 space-y-3">{more.map((n) => <NumberLine key={n.phone} n={n} name={u.name} />)}</div>
        </details>
      )}
    </div>
  );
}

function NumberLine({ n, name }: { n: HostNumber; name: string }) {
  const shown = formatPhone(n.phone);
  const hello = `Hello ${firstName(name)}, I'm reaching out from EverMore about your page.`;
  return (
    <div>
      <p className="font-medium whitespace-nowrap text-navy tabular-nums">{shown}</p>
      <p className={cn("text-xs", n.own ? "text-success" : "text-muted-foreground")}>{n.source}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        <a href={`tel:${n.phone}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-navy px-3 text-xs text-ivory" aria-label={`Call ${name} on ${shown}`}>
          <Phone className="h-3.5 w-3.5" aria-hidden /> Call
        </a>
        <a href={whatsappTo(n.phone, hello)} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs text-navy ring-1 ring-border" aria-label={`WhatsApp ${name} on ${shown}`}>
          <MessageCircle className="h-3.5 w-3.5" aria-hidden /> WhatsApp
        </a>
        <CopyButton text={shown} label="Copy" variant="ghost" className="h-8 px-2 text-xs" />
      </div>
    </div>
  );
}
