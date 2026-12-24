import type { Metadata } from "next";
import { listDeliveryZones } from "@leadbuddy/db";
import { DeleteButton } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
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
import { formatMkd } from "@/lib/format";
import { ZoneDialog } from "./zone-dialog";

export const metadata: Metadata = { title: "Достава | LeadBuddy" };

export default async function DeliveryPage() {
  const user = await requireUser();
  const zones = await listDeliveryZones(user.businessId, getDb());
  const canEdit = user.role === "owner";

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Достава"
        description={
          canEdit
            ? "Градови во кои доставувате. Прашање за друг град чека човек."
            : "Само сопственикот може да ги менува градовите."
        }
      >
        {canEdit ? <ZoneDialog /> : null}
      </PageHeader>

      {zones.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Сѐ уште нема градови.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Град</TableHead>
              <TableHead className="text-right">Цена</TableHead>
              <TableHead>Време на достава</TableHead>
              {canEdit ? (
                <TableHead>
                  <span className="sr-only">Акции</span>
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {zones.map((zone) => (
              <TableRow key={zone.id}>
                <TableCell className="font-medium">{zone.city}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMkd(zone.price)}</TableCell>
                <TableCell>{zone.deliveryTime}</TableCell>
                {canEdit ? (
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <ZoneDialog zone={zone} />
                      <DeleteButton url={`/api/delivery-zones/${zone.id}`} name={zone.city} />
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
