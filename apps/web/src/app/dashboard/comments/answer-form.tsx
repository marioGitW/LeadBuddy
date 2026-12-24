"use client";

import { useState } from "react";
import { Field } from "@/components/field";
import { useSave } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { CommentAction } from "@/lib/comment-schema";

/** Approve, edit and send, hide or ignore. `draft` is what the text field starts with. */
export function AnswerForm({
  commentId,
  suggestion,
  draft,
  canIgnore,
}: {
  commentId: string;
  suggestion: string | null;
  draft: string;
  canIgnore: boolean;
}) {
  const [text, setText] = useState(draft);
  // The row changes after the page data is loaded again. Until then nothing can be clicked twice.
  const [done, setDone] = useState(false);
  const { save, pending, failure } = useSave(() => setDone(true));
  const act = (action: CommentAction) => save("POST", `/api/comments/${commentId}`, action);
  const disabled = pending || done;
  const isApproval = suggestion !== null && text.trim() === suggestion.trim();

  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void act({ action: "reply", text });
      }}
    >
      <Field
        id={`reply-${commentId}`}
        label={isApproval ? "Предложен одговор" : "Одговор"}
        error={failure?.fields?.text}
      >
        {(field) => (
          <Textarea
            {...field}
            value={text}
            disabled={disabled}
            onChange={(event) => setText(event.target.value)}
          />
        )}
      </Field>
      {failure && !failure.fields ? (
        <p role="alert" className="text-sm text-destructive">
          {failure.error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={disabled}>
          {isApproval ? "Одобри и испрати" : "Испрати"}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          disabled={disabled}
          onClick={() => void act({ action: "hide" })}
        >
          Скриј го коментарот
        </Button>
        {canIgnore ? (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            disabled={disabled}
            onClick={() => void act({ action: "ignore" })}
          >
            Игнорирај
          </Button>
        ) : null}
      </div>
    </form>
  );
}
