"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ApiError } from "@/lib/api";
import { sendJson } from "@/lib/api-client";

/** Sends a form to the API, keeps the error to show, and reloads the page data on success. */
export function useSave(onSaved: () => void) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);

  async function save(method: "POST" | "PUT" | "PATCH" | "DELETE", url: string, body?: unknown) {
    setPending(true);
    setFailure(null);
    const result = await sendJson(method, url, body);
    setPending(false);
    if (result) {
      setFailure(result);
      return;
    }
    onSaved();
    router.refresh();
  }

  return { save, pending, failure, clearFailure: () => setFailure(null) };
}

/** A button that opens a form. The form is created on opening, so it always starts clean. */
export function FormDialog({
  trigger,
  title,
  children,
}: {
  trigger: React.ReactNode;
  title: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children(() => setOpen(false))}
      </DialogContent>
    </Dialog>
  );
}

export function FormActions({ pending, error }: { pending: boolean; error?: string }) {
  return (
    <>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Се зачувува..." : "Зачувај"}
        </Button>
      </DialogFooter>
    </>
  );
}

/** Asks before deleting, because deleted rows cannot be restored. */
export function DeleteButton({ url, name }: { url: string; name: string }) {
  const [open, setOpen] = useState(false);
  const { save, pending, failure } = useSave(() => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Избриши: ${name}`}>
          Избриши
        </Button>
      </DialogTrigger>
      <DialogContent role="alertdialog">
        <DialogHeader>
          <DialogTitle>Да се избрише?</DialogTitle>
          <DialogDescription>„{name}“ ќе се избрише и не може да се врати.</DialogDescription>
        </DialogHeader>
        {failure ? (
          <p role="alert" className="text-sm text-destructive">
            {failure.error}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Откажи
          </Button>
          <Button variant="destructive" disabled={pending} onClick={() => save("DELETE", url)}>
            Избриши
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The edit button of a table row. */
export function EditButton({ name, ...props }: { name: string } & React.ComponentProps<"button">) {
  return (
    <Button variant="outline" size="sm" aria-label={`Измени: ${name}`} {...props}>
      Измени
    </Button>
  );
}
