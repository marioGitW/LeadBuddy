import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function DashboardNotFound() {
  return (
    <div className="grid justify-items-start gap-4">
      <h1 className="text-2xl font-semibold">Страницата не постои</h1>
      <Button asChild variant="outline">
        <Link href="/dashboard">Назад на почетна</Link>
      </Button>
    </div>
  );
}
