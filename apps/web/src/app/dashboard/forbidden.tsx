import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Shown with status 403 when an employee opens an owner-only page (`requireOwner`). */
export default function DashboardForbidden() {
  return (
    <div className="grid justify-items-start gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Немате пристап</h1>
        <p className="text-sm text-muted-foreground">
          Само сопственикот може да ја отвори оваа страница.
        </p>
      </div>
      <Button asChild variant="outline">
        <Link href="/dashboard">Назад на почетна</Link>
      </Button>
    </div>
  );
}
