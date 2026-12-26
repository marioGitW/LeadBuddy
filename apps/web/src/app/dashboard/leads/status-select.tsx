"use client";

import type { LeadStatus } from "@leadbuddy/db";
import { useSave } from "@/components/form-dialog";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { LEAD_STATUS_LABELS } from "@/lib/lead-labels";

const CHOICES = ["new", "contacted", "lost"] as const;

/** Saves as soon as another status is chosen. The lead then moves to the other tab. */
export function StatusSelect({
  leadId,
  name,
  status,
}: {
  leadId: string;
  name: string;
  status: LeadStatus;
}) {
  const { save, pending, failure } = useSave(() => undefined);
  return (
    <>
      <NativeSelect
        size="sm"
        aria-label={`Состојба: ${name}`}
        value={status}
        disabled={pending}
        onChange={(event) =>
          void save("PATCH", `/api/leads/${leadId}`, { status: event.target.value })
        }
      >
        {CHOICES.map((choice) => (
          <NativeSelectOption key={choice} value={choice}>
            {LEAD_STATUS_LABELS[choice]}
          </NativeSelectOption>
        ))}
        {/* The order was cancelled, so the user can choose again. */}
        {status === "ordered" ? (
          <NativeSelectOption value="ordered" disabled>
            {LEAD_STATUS_LABELS.ordered}
          </NativeSelectOption>
        ) : null}
      </NativeSelect>
      {failure ? (
        <p role="alert" className="text-sm text-destructive">
          {failure.error}
        </p>
      ) : null}
    </>
  );
}
