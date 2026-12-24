import { Label } from "@/components/ui/label";

/** A label, one input, and below it the error or a hint, linked for screen readers. */
export function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: (props: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
  }) => React.ReactNode;
}) {
  const note = error ?? hint;
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": note ? `${id}-note` : undefined,
      })}
      {note ? (
        <p
          id={`${id}-note`}
          className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
        >
          {note}
        </p>
      ) : null}
    </div>
  );
}

/** Null for an empty number field: the server says what is wrong when it is required. */
export function toNumber(text: string): number | null {
  return text.trim() === "" ? null : Number(text);
}
