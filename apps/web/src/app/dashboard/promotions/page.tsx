import type { Metadata } from "next";
import { listProducts, listPromotions, type PromotionDetails, skopjeDay } from "@leadbuddy/db";
import { DeleteButton } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireUser } from "@/lib/current-user";
import { getDb } from "@/lib/db";
import { formatDay, formatMkd } from "@/lib/format";
import { PromotionDialog } from "./promotion-dialog";

export const metadata: Metadata = { title: "Промоции | LeadBuddy" };

const STATUS: Record<
  PromotionDetails["status"],
  { label: string; variant: "default" | "secondary" | "outline" }
> = {
  active: { label: "Активна", variant: "default" },
  scheduled: { label: "Закажана", variant: "secondary" },
  ended: { label: "Завршена", variant: "outline" },
};

export default async function PromotionsPage() {
  const user = await requireUser();
  const db = getDb();
  const now = new Date();
  const canEdit = user.role === "owner";
  const [promotions, products] = await Promise.all([
    listPromotions(user.businessId, db, now),
    canEdit ? listProducts(user.businessId, db) : [],
  ]);
  const form = {
    products: products.map(({ id, name }) => ({ id, name })),
    today: skopjeDay(now),
  };

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Промоции"
        description={
          canEdit
            ? "Попустот важи од првиот до крајот на последниот ден."
            : "Само сопственикот може да ги менува промоциите."
        }
      >
        {canEdit ? <PromotionDialog {...form} /> : null}
      </PageHeader>

      {promotions.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Сѐ уште нема промоции.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Промоција</TableHead>
              <TableHead className="text-right">Попуст</TableHead>
              <TableHead>Период</TableHead>
              <TableHead>Статус</TableHead>
              {canEdit ? (
                <TableHead>
                  <span className="sr-only">Акции</span>
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {promotions.map((promotion) => (
              <TableRow key={promotion.id}>
                <TableCell className="min-w-48 whitespace-normal">
                  <div className="font-medium">{promotion.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {promotion.productName ?? "Сите производи"}
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {promotion.discountPercent !== null
                    ? `${promotion.discountPercent}%`
                    : formatMkd(promotion.discountAmount ?? 0)}
                </TableCell>
                <TableCell className="tabular-nums">
                  {formatDay(promotion.startsOn)} - {formatDay(promotion.endsOn)}
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS[promotion.status].variant}>
                    {STATUS[promotion.status].label}
                  </Badge>
                </TableCell>
                {canEdit ? (
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <PromotionDialog promotion={promotion} {...form} />
                      <DeleteButton
                        url={`/api/promotions/${promotion.id}`}
                        name={promotion.title}
                      />
                    </div>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
