"use client";

import { useState } from "react";
import { Field } from "@/components/field";
import { FormActions, FormDialog, useSave } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** For a buyer who is saved twice, for example after a typing mistake on the order page. */
export function MergeDialog({ leadId, name }: { leadId: string; name: string }) {
  return (
    <FormDialog
      title={`Спој го ${name} со друг купувач`}
      trigger={
        <Button variant="outline" size="sm" aria-label={`Спој: ${name}`}>
          Спој
        </Button>
      }
    >
      {(close) => <MergeForm leadId={leadId} close={close} />}
    </FormDialog>
  );
}

function MergeForm({ leadId, close }: { leadId: string; close: () => void }) {
  const [username, setUsername] = useState("");
  const { save, pending, failure } = useSave(close);
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save("POST", `/api/leads/${leadId}/merge`, { username });
      }}
    >
      <p className="text-sm text-muted-foreground">
        Нарачките и пораките на двајцата ќе бидат кај еден купувач. Ова не може да се врати.
      </p>
      <Field
        id="username"
        label="Корисничко име на другиот купувач"
        error={failure?.fields?.username}
      >
        {(field) => (
          <Input
            {...field}
            autoComplete="off"
            autoCapitalize="none"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        )}
      </Field>
      <FormActions pending={pending} error={failure?.fields ? undefined : failure?.error} />
    </form>
  );
}
