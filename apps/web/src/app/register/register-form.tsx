"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field } from "@/components/field";
import { useSave } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { suggestSlug } from "@/lib/slug";

const FIELDS = [
  { name: "businessName", label: "Име на бизнисот", type: "text", autoComplete: "organization" },
  {
    name: "slug",
    label: "Адреса на страницата за нарачки",
    type: "text",
    autoComplete: "off",
    hint: "Дел од линкот што ќе го ставите во профилот на Instagram. Подоцна не може да се смени.",
  },
  { name: "ownerName", label: "Вашето име", type: "text", autoComplete: "name" },
  { name: "email", label: "Е-пошта", type: "email", autoComplete: "email" },
  {
    name: "password",
    label: "Лозинка",
    type: "password",
    autoComplete: "new-password",
    hint: "Најмалку 8 знаци.",
  },
  {
    name: "repeatPassword",
    label: "Повторете ја лозинката",
    type: "password",
    autoComplete: "new-password",
  },
] as const;

type FieldName = (typeof FIELDS)[number]["name"];

const EMPTY: Record<FieldName, string> = {
  businessName: "",
  slug: "",
  ownerName: "",
  email: "",
  password: "",
  repeatPassword: "",
};

export function RegisterForm() {
  const router = useRouter();
  const [form, setForm] = useState(EMPTY);
  // The address follows the business name until the owner types their own.
  const [ownSlug, setOwnSlug] = useState(false);
  const { save, pending, failure } = useSave(() => router.push("/dashboard"));

  function change(name: FieldName, value: string) {
    if (name === "slug") setOwnSlug(value !== "");
    setForm({
      ...form,
      [name]: value,
      ...(name === "businessName" && !ownSlug ? { slug: suggestSlug(value) } : {}),
    });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    save("POST", "/api/register", form);
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      {FIELDS.map(({ name, label, type, autoComplete, ...rest }) => (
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
              type={type}
              autoComplete={autoComplete}
              value={form[name]}
              onChange={(e) => change(name, e.target.value)}
            />
          )}
        </Field>
      ))}
      {failure ? (
        <p role="alert" className="text-sm text-destructive">
          {failure.error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Се регистрира..." : "Регистрирај се"}
      </Button>
    </form>
  );
}
