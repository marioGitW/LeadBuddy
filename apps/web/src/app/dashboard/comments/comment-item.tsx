import type { InboxComment } from "@leadbuddy/db";
import { Badge } from "@/components/ui/badge";
import { INTENT_LABELS, reasonText, sendErrorText } from "@/lib/comment-labels";
import { formatDateTime } from "@/lib/format";
import { AnswerForm } from "./answer-form";

export function CommentItem({ comment }: { comment: InboxComment }) {
  const { analysis, post, reply } = comment;
  const isOpen = ["analyzed", "waiting_human", "ignored"].includes(comment.status);

  return (
    <li className="grid gap-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <p className="font-medium">{comment.username ? `@${comment.username}` : "Купувач"}</p>
        <p className="text-muted-foreground">{formatDateTime(comment.igCreatedAt)}</p>
      </div>
      <p className="break-words">{comment.text}</p>
      <p className="truncate text-sm text-muted-foreground">
        Објава:{" "}
        {post.permalink ? (
          <a href={post.permalink} target="_blank" rel="noreferrer" className="underline">
            {post.caption}
          </a>
        ) : (
          post.caption
        )}
      </p>

      {analysis ? (
        <div className="flex flex-wrap gap-2">
          {analysis.intent ? (
            <Badge variant={analysis.intent === "complaint" ? "destructive" : "default"}>
              {INTENT_LABELS[analysis.intent]}
            </Badge>
          ) : null}
          {[analysis.productName, analysis.variant, analysis.city].map((value, i) =>
            value ? (
              <Badge key={i} variant="secondary">
                {value}
              </Badge>
            ) : null,
          )}
          {analysis.confidence === null ? null : (
            <Badge variant="outline">Сигурност {Math.round(analysis.confidence * 100)}%</Badge>
          )}
        </div>
      ) : null}

      {isOpen && analysis?.needsHuman ? (
        <p className="text-sm">
          <span className="font-medium">Потребен е човек.</span> {reasonText(analysis.reason)}
        </p>
      ) : null}
      {comment.status === "new" ? (
        <p role="status" className="text-sm text-muted-foreground">
          Се анализира...
        </p>
      ) : null}

      {isOpen && reply?.status === "failed" ? (
        <p role="alert" className="text-sm text-destructive">
          {reply.kind === "hide" ? "Коментарот не е скриен." : "Одговорот не е испратен."}{" "}
          {sendErrorText(reply.error)} Обидете се повторно.
        </p>
      ) : null}
      {isOpen && reply?.status === "pending" ? (
        <div className="grid gap-1 text-sm">
          {reply.text ? <p className="break-words">{reply.text}</p> : null}
          <p role="status" className="text-muted-foreground">
            {reply.kind === "hide" ? "Се скрива..." : "Се испраќа..."}
          </p>
        </div>
      ) : null}
      {isOpen && reply?.status !== "pending" ? (
        <AnswerForm
          // A new failed reply starts the form again, with the text that was not sent.
          key={reply?.id ?? "first"}
          commentId={comment.id}
          suggestion={analysis?.suggestedReply ?? null}
          draft={reply?.text ?? analysis?.suggestedReply ?? ""}
          canIgnore={comment.status !== "ignored"}
        />
      ) : null}

      {!isOpen && reply ? <SentReply reply={reply} /> : null}
    </li>
  );
}

function SentReply({ reply }: { reply: NonNullable<InboxComment["reply"]> }) {
  const action = reply.kind === "hide" ? "Скриено" : "Одговорено";
  const who =
    reply.mode === "auto" ? " автоматски" : reply.sentByName ? `: ${reply.sentByName}` : "";
  return (
    <div className="grid gap-1 border-l-2 pl-3 text-sm">
      {reply.text ? <p className="break-words">{reply.text}</p> : null}
      <p className="text-muted-foreground">
        {action}
        {who}
        {reply.sentAt ? `, ${formatDateTime(reply.sentAt)}` : ""}
      </p>
    </div>
  );
}
