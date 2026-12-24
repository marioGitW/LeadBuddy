import type { Metadata } from "next";
import Link from "next/link";
import { countInboxComments, INBOX_TABS, type InboxTab, listInboxComments } from "@leadbuddy/db";
import { AutoRefresh } from "@/components/auto-refresh";
import { PageHeader } from "@/components/page-header";
import { EMPTY_TAB, TAB_LABELS } from "@/lib/comment-labels";
import { requireUser } from "@/lib/current-user";
import { getDb } from "@/lib/db";
import { cn } from "@/lib/utils";
import { CommentItem } from "./comment-item";

export const metadata: Metadata = { title: "Коментари | LeadBuddy" };

const TABS = Object.keys(INBOX_TABS) as InboxTab[];

const url = (tab: InboxTab, page = 1) =>
  `/dashboard/comments?tab=${tab}${page > 1 ? `&page=${page}` : ""}`;

export default async function CommentsPage({ searchParams }: PageProps<"/dashboard/comments">) {
  const user = await requireUser();
  const query = await searchParams;
  const tab = TABS.find((name) => name === query.tab) ?? "waiting";
  const page = /^[1-9]\d{0,4}$/.test(String(query.page)) ? Number(query.page) : 1;

  const [{ comments, hasMore }, counts] = await Promise.all([
    listInboxComments(user.businessId, getDb(), tab, page),
    countInboxComments(user.businessId, getDb()),
  ]);
  // Look more often while the AI or the worker is busy with something on the page.
  const isBusy = comments.some((c) => c.status === "new" || c.reply?.status === "pending");

  return (
    <div className="grid gap-6">
      <AutoRefresh seconds={isBusy ? 3 : 15} />
      <PageHeader
        title="Коментари"
        description="Одобрете го предлогот, сменете го, скријте го коментарот или игнорирајте го."
      />
      <nav aria-label="Коментари по состојба" className="flex flex-wrap gap-1 text-sm">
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
            {TAB_LABELS[name]} ({counts[name]})
          </Link>
        ))}
      </nav>
      {comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">{EMPTY_TAB[tab]}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {comments.map((comment) => (
            <CommentItem key={comment.id} comment={comment} />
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
