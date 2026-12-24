"use client";

import { useState } from "react";
import type { BusinessSettings } from "@leadbuddy/db";
import { Field } from "@/components/field";
import { useSave } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const TONES = [
  { value: "formal", label: "Со „Вие“", description: "На пример: Нарачајте преку линкот." },
  { value: "informal", label: "Со „ти“", description: "На пример: Нарачај преку линкот." },
] as const;

// PRD.md AC-C6 to AC-C8.
const LEVELS = [
  {
    value: 1,
    label: "Ниво 1: сѐ чека одобрување",
    description: "Ништо не се испраќа додека некој не го одобри одговорот.",
  },
  {
    value: 2,
    label: "Ниво 2: само пофалби и спам",
    description: "На пофалби се одговара, а спамот се крие автоматски. Сѐ друго чека одобрување.",
  },
  {
    value: 3,
    label: "Ниво 3: автоматски одговори",
    description: "На сите коментари се одговара автоматски кога предлогот е доволно сигурен.",
  },
] as const;

export function SettingsForm({ settings }: { settings: BusinessSettings }) {
  const [name, setName] = useState(settings.name);
  const [tone, setTone] = useState(settings.tone);
  const [automationLevel, setAutomationLevel] = useState(settings.automationLevel);
  const [privateRepliesEnabled, setPrivateRepliesEnabled] = useState(
    settings.privateRepliesEnabled,
  );
  const [testAccounts, setTestAccounts] = useState(settings.testAccounts.join(", "));
  const [saved, setSaved] = useState(false);
  const { save, pending, failure } = useSave(() => setSaved(true));
  const errors = failure?.fields ?? {};

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    save("PUT", "/api/settings", {
      name,
      tone,
      automationLevel,
      privateRepliesEnabled,
      testAccounts: testAccounts.split(/[\s,]+/),
    });
  }

  return (
    <form onSubmit={submit} onChange={() => setSaved(false)} noValidate className="grid gap-8">
      <Field id="name" label="Име на бизнисот" error={errors.name}>
        {(field) => <Input {...field} value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>

      <fieldset className="grid gap-3">
        <legend className="mb-3 text-sm font-medium">Тон на одговорите</legend>
        {TONES.map((option) => (
          <Choice
            key={option.value}
            type="radio"
            name="tone"
            label={option.label}
            description={option.description}
            checked={tone === option.value}
            onChange={() => setTone(option.value)}
          />
        ))}
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-3 text-sm font-medium">Автоматизација</legend>
        {LEVELS.map((option) => (
          <Choice
            key={option.value}
            type="radio"
            name="automationLevel"
            label={option.label}
            description={option.description}
            checked={automationLevel === option.value}
            onChange={() => setAutomationLevel(option.value)}
          />
        ))}
        <p className="text-sm text-muted-foreground">
          Поплаки, теми за човек и прашања за кои нема податок секогаш чекаат човек, на секое ниво.
        </p>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="mb-3 text-sm font-medium">Приватни пораки</legend>
        <Choice
          type="checkbox"
          name="privateRepliesEnabled"
          label="Испраќај приватна порака за нарачка"
          description="Купувач од листата подолу добива една порака кога ќе покаже интерес."
          checked={privateRepliesEnabled}
          onChange={() => setPrivateRepliesEnabled(!privateRepliesEnabled)}
        />
        <Field
          id="testAccounts"
          label="Тест сметки"
          hint="Кориснички имиња на Instagram, одвоени со запирка. Само тие добиваат приватни пораки, сите други нарачуваат преку линкот во профилот."
          error={errors.testAccounts}
        >
          {(field) => (
            <Textarea
              {...field}
              value={testAccounts}
              onChange={(e) => setTestAccounts(e.target.value)}
            />
          )}
        </Field>
      </fieldset>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Се зачувува..." : "Зачувај"}
        </Button>
        {failure ? (
          <p role="alert" className="text-sm text-destructive">
            {failure.error}
          </p>
        ) : null}
        <p role="status" className="text-sm text-muted-foreground">
          {saved ? "Поставките се зачувани." : ""}
        </p>
      </div>
    </form>
  );
}

function Choice({
  type,
  name,
  label,
  description,
  checked,
  onChange,
}: {
  type: "radio" | "checkbox";
  name: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex items-start gap-3 rounded-md border p-4 has-checked:border-primary has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50">
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={onChange}
        className="mt-0.5 size-4 shrink-0 accent-primary outline-none"
      />
      <span className="grid gap-1 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">{description}</span>
      </span>
    </label>
  );
}
