"use client";

import { useState } from "react";
import { Field } from "@/components/field";
import { useSave } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const EMPTY = { currentPassword: "", newPassword: "", repeatPassword: "" };

const FIELDS = [
  { name: "currentPassword", label: "Сегашна лозинка", autoComplete: "current-password" },
  {
    name: "newPassword",
    label: "Нова лозинка",
    autoComplete: "new-password",
    hint: "Најмалку 8 знаци.",
  },
  { name: "repeatPassword", label: "Повторете ја новата лозинка", autoComplete: "new-password" },
] as const;

export function PasswordForm({ email }: { email: string }) {
  const [form, setForm] = useState(EMPTY);
  const [saved, setSaved] = useState(false);
  const { save, pending, failure } = useSave(() => {
    setForm(EMPTY);
    setSaved(true);
  });

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    save("PUT", "/api/account/password", form);
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <h2 className="text-lg font-semibold">Смени лозинка</h2>
      {/* Tells password managers which account the new password belongs to. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      {FIELDS.map(({ name, label, autoComplete, ...rest }) => (
        <Field
          key={name}
          id={name}
          label={label}
          hint={"hint" in rest ? rest.hint : undefined}
          error={failure?.fields?.[name]}
        >
          {(field) => (
            <Input
              {...field}
              type="password"
              autoComplete={autoComplete}
              value={form[name]}
              onChange={(e) => {
                setSaved(false);
                setForm({ ...form, [name]: e.target.value });
              }}
            />
          )}
        </Field>
      ))}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Се зачувува..." : "Смени лозинка"}
        </Button>
        {failure ? (
          <p role="alert" className="text-sm text-destructive">
            {failure.error}
          </p>
        ) : null}
        <p role="status" className="text-sm text-muted-foreground">
          {saved ? "Лозинката е сменета." : ""}
        </p>
      </div>
    </form>
  );
}
