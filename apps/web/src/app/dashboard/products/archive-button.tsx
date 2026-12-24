"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { sendJson } from "@/lib/api-client";

/** Archives a product, or restores an archived one. */
export function ArchiveButton({
  productId,
  productName,
  archived,
}: {
  productId: string;
  productName: string;
  archived: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const label = archived ? "Врати" : "Архивирај";

  function toggle() {
    startTransition(async () => {
      const failure = await sendJson("PATCH", `/api/products/${productId}`, {
        archived: !archived,
      });
      setError(failure?.error ?? null);
      if (!failure) router.refresh();
    });
  }

  return (
    <div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={toggle}
        aria-label={`${label}: ${productName}`}
      >
        {label}
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
