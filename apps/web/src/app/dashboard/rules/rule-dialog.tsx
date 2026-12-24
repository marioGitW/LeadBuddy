"use client";

import { useState } from "react";
import type { KbRuleDetails } from "@leadbuddy/db";
import { Field } from "@/components/field";
import { EditButton, FormActions, FormDialog, useSave } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type RuleType = KbRuleDetails["type"];

const TEXT: Record<RuleType, { add: string; title: string; edit: string }> = {
  faq: { add: "Додај прашање", title: "Ново прашање", edit: "Измени прашање" },
  never_auto: { add: "Додај тема", title: "Нова тема", edit: "Измени тема" },
};

/** Adds a question or a topic, or changes `rule`. */
export function RuleDialog({ type, rule }: { type: RuleType; rule?: KbRuleDetails }) {
  const text = TEXT[type];
  return (
    <FormDialog
      title={rule ? text.edit : text.title}
      trigger={rule ? <EditButton name={rule.topic} /> : <Button>{text.add}</Button>}
    >
      {(close) => <RuleForm type={type} rule={rule} onSaved={close} />}
    </FormDialog>
  );
}

function RuleForm({
  type,
  rule,
  onSaved,
}: {
  type: RuleType;
  rule?: KbRuleDetails;
  onSaved: () => void;
}) {
  const [topic, setTopic] = useState(rule?.topic ?? "");
  const [answer, setAnswer] = useState(rule?.answer ?? "");
  const { save, pending, failure } = useSave(onSaved);
  const errors = failure?.fields ?? {};

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const body = type === "faq" ? { type, topic, answer } : { type, topic };
    if (rule) save("PUT", `/api/kb-rules/${rule.id}`, body);
    else save("POST", "/api/kb-rules", body);
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field
        id="topic"
        label={type === "faq" ? "Прашање" : "Тема"}
        hint={type === "faq" ? undefined : "На пример: рекламации"}
        error={errors.topic}
      >
        {(field) => <Input {...field} value={topic} onChange={(e) => setTopic(e.target.value)} />}
      </Field>
      {type === "faq" ? (
        <Field
          id="answer"
          label="Одговор"
          hint="Пишете на кирилица, за да може да се користи во одговорите."
          error={errors.answer}
        >
          {(field) => (
            <Textarea {...field} value={answer} onChange={(e) => setAnswer(e.target.value)} />
          )}
        </Field>
      ) : null}
      <FormActions pending={pending} error={failure?.error} />
    </form>
  );
}
