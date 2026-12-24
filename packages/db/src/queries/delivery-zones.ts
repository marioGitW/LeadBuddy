import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { normalizeText } from "../normalize.ts";

export type DeliveryZoneInput = { city: string; price: number; deliveryTime: string };
export type DeliveryZoneDetails = DeliveryZoneInput & { id: string };

export function listDeliveryZones(
  businessId: string,
  db: PrismaClient,
): Promise<DeliveryZoneDetails[]> {
  return db.deliveryZone.findMany({
    where: { businessId },
    select: { id: true, city: true, price: true, deliveryTime: true },
    orderBy: { city: "asc" },
  });
}

/**
 * Adds a zone, or changes the one with `zoneId`. A city is a duplicate when it is spelled
 * the same after normalization, so "Скопје" and "Skopje" are one city.
 */
export async function saveDeliveryZone(
  businessId: string,
  db: PrismaClient,
  zoneId: string | null,
  input: DeliveryZoneInput,
): Promise<"saved" | "duplicate" | "not_found"> {
  const { city, price, deliveryTime } = input;
  const data = { city, cityNormalized: normalizeText(city), price, deliveryTime };
  try {
    if (zoneId === null) {
      await db.deliveryZone.create({ data: { businessId, ...data } });
      return "saved";
    }
    const updated = await db.deliveryZone.updateMany({ where: { id: zoneId, businessId }, data });
    return updated.count > 0 ? "saved" : "not_found";
  } catch (error) {
    // Unique (business_id, city_normalized).
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return "duplicate";
    }
    throw error;
  }
}

/** Orders keep their city and delivery price. Returns false when there is no such zone. */
export async function deleteDeliveryZone(
  businessId: string,
  db: PrismaClient,
  zoneId: string,
): Promise<boolean> {
  const deleted = await db.deliveryZone.deleteMany({ where: { id: zoneId, businessId } });
  return deleted.count > 0;
}
