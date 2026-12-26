import type { Metadata } from "next";
import Link from "next/link";
import { getDashboardSummary } from "@leadbuddy/db";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/current-user";
import { getDb } from "@/lib/db";

export const metadata: Metadata = { title: "Почетна | LeadBuddy" };

export default async function DashboardPage() {
  const user = await requireUser();

  // The business always comes from the session, never from the URL (DB.md section 6).
  const summary = await getDashboardSummary(user.businessId, getDb());

  const tiles = [
    { label: "Активни производи", value: summary.activeProducts },
    { label: "Коментари што чекаат одговор", value: summary.waitingComments },
    { label: "Нови нарачки", value: summary.newOrders },
  ];

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{summary.business.name}</h1>
        <p className="text-sm text-muted-foreground">
          Ниво на автоматизација: {summary.business.automationLevel}
        </p>
        <p className="text-sm text-muted-foreground">
          Страница за нарачки, за линкот во профилот на Instagram:{" "}
          <Link href={`/order/${summary.business.slug}`} target="_blank" className="underline">
            /order/{summary.business.slug}
          </Link>
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {tiles.map((tile) => (
          <Card key={tile.label}>
            <CardHeader>
              <CardDescription>{tile.label}</CardDescription>
              <CardTitle className="text-3xl">{tile.value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
    </div>
  );
}
