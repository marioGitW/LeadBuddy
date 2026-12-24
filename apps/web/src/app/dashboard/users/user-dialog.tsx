"use client";

import { useState } from "react";
import type { UserDetails } from "@leadbuddy/db";
import { Field } from "@/components/field";
import { EditButton, FormActions, FormDialog, useSave } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ROLE_LABELS } from "@/lib/roles";

/** Adds a user, or changes `user`. `isSelf` marks the owner's own account. */
export function UserDialog({ user, isSelf = false }: { user?: UserDetails; isSelf?: boolean }) {
  return (
    <FormDialog
      title={user ? "Измени корисник" : "Нов корисник"}
      trigger={user ? <EditButton name={user.name} /> : <Button>Додај корисник</Button>}
    >
      {(close) => <UserForm user={user} isSelf={isSelf} onSaved={close} />}
    </FormDialog>
  );
}

function UserForm({
  user,
  isSelf,
  onSaved,
}: {
  user?: UserDetails;
  isSelf: boolean;
  onSaved: () => void;
}) {
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [role, setRole] = useState<UserDetails["role"]>(user?.role ?? "employee");
  const [password, setPassword] = useState("");
  const { save, pending, failure } = useSave(onSaved);
  const errors = failure?.fields ?? {};

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const body = { name, email, role, password };
    if (user) save("PUT", `/api/users/${user.id}`, body);
    else save("POST", "/api/users", body);
  }

  return (
    <form onSubmit={submit} noValidate autoComplete="off" className="grid gap-4">
      <Field id="name" label="Име" error={errors.name}>
        {(field) => <Input {...field} value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field id="email" label="Е-пошта" hint="Со неа се најавува." error={errors.email}>
        {(field) => (
          <Input {...field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        )}
      </Field>
      <Field
        id="role"
        label="Улога"
        hint={
          isSelf
            ? "Својата улога не можете да ја смените."
            : "Вработен не може да менува производи, поставки и корисници."
        }
        error={errors.role}
      >
        {(field) => (
          <NativeSelect
            {...field}
            disabled={isSelf}
            value={role}
            onChange={(e) => setRole(e.target.value as UserDetails["role"])}
          >
            {(["employee", "owner"] as const).map((value) => (
              <NativeSelectOption key={value} value={value}>
                {ROLE_LABELS[value]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </Field>
      {isSelf ? null : (
        <Field
          id="password"
          label={user ? "Нова лозинка" : "Лозинка"}
          hint={
            user
              ? "Оставете празно за да остане сегашната."
              : "Најмалку 8 знаци. Предајте му ја на корисникот, а тој потоа може да ја смени."
          }
          error={errors.password}
        >
          {(field) => (
            // Readable on purpose: the owner has to pass it on.
            <Input
              {...field}
              autoComplete="off"
              spellCheck={false}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
      )}
      <FormActions pending={pending} error={failure?.error} />
    </form>
  );
}
