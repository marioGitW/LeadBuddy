import type { Metadata } from "next";
import Link from "next/link";
import { countLeads, listLeads } from "@leadbuddy/db";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/current-user";
import { getDb } from "@/lib/db";
import { EMPTY_LEADS, LEAD_TAB_LABELS } from "@/lib/lead-labels";
import { cn } from "@/lib/utils";
import { LeadItem } from "./lead-item";

export const metadata: Metadata = { title: "Купувачи | LeadBuddy" };

const TABS = ["new", "contacted", "ordered", "lost"] as const;
type Tab = (typeof TABS)[number];

const url = (tab: Tab, page = 1) => `/dashboard/leads?tab=${tab}${page > 1 ? `&page=${page}` : ""}`;

export default async function LeadsPage({ searchParams }: PageProps<"/dashboard/leads">) {
  const user = await requireUser();
  const query = await searchParams;
  const tab = TABS.find((name) => name === query.tab) ?? "new";
  const page = /^[1-9]\d{0,4}$/.test(String(query.page)) ? Number(query.page) : 1;

  const [{ leads, hasMore }, counts] = await Promise.all([
    listLeads(user.businessId, getDb(), tab, page),
    countLeads(user.businessId, getDb()),
  ]);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Купувачи"
        description="Сите што прашале за производ или нарачале. Еден купувач е запишан еднаш."
      />
      <nav aria-label="Купувачи по состојба" className="flex flex-wrap gap-1 text-sm">
        {TABS.map((name) => (
          <Link
            key={name}
            href={url(name)}
            aria-current={name === tab ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 hover:bg-accent",
              name === tab ? "bg-accent font-medium" : "text-muted-foreground",
            )}
          >
            {LEAD_TAB_LABELS[name]} ({counts[name]})
          </Link>
        ))}
      </nav>
      {leads.length === 0 ? (
        <p className="text-sm text-muted-foreground">{EMPTY_LEADS[tab]}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {leads.map((lead) => (
            <LeadItem key={lead.id} lead={lead} />
          ))}
        </ul>
      )}
      {page > 1 || hasMore ? (
        <nav aria-label="Страници" className="flex justify-between text-sm">
          {page > 1 ? <Link href={url(tab, page - 1)}>Понови</Link> : <span />}
          {hasMore ? <Link href={url(tab, page + 1)}>Постари</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}
