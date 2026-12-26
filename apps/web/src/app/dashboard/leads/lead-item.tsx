import type { LeadDetails } from "@leadbuddy/db";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/format";
import { MergeDialog } from "./merge-dialog";
import { StatusSelect } from "./status-select";

export function LeadItem({ lead }: { lead: LeadDetails }) {
  const { firstCommentText, firstPost, orderCount } = lead;
  const name = lead.username ? `@${lead.username}` : "Купувач";

  return (
    <li className="grid gap-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <p className="font-medium">
          {lead.username ? (
            <a
              href={`https://www.instagram.com/${lead.username}/`}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              {name}
            </a>
          ) : (
            name
          )}
        </p>
        <p className="text-muted-foreground">{formatDateTime(lead.createdAt)}</p>
      </div>
      {firstCommentText ? (
        <p className="break-words">{firstCommentText}</p>
      ) : (
        <p className="text-sm text-muted-foreground">Нема зачуван коментар.</p>
      )}
      {firstPost ? (
        <p className="truncate text-sm text-muted-foreground">
          Објава:{" "}
          {firstPost.permalink ? (
            <a href={firstPost.permalink} target="_blank" rel="noreferrer" className="underline">
              {firstPost.caption}
            </a>
          ) : (
            firstPost.caption
          )}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {orderCount > 0 ? (
          <Badge>Нарачки: {orderCount}</Badge>
        ) : (
          <StatusSelect leadId={lead.id} name={name} status={lead.status} />
        )}
        <MergeDialog leadId={lead.id} name={name} />
      </div>
    </li>
  );
}
