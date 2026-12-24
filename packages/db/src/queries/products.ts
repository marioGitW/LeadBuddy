import type { VariantAttribute } from "../generated/prisma/enums.ts";
import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import { buildAliasesNormalized } from "../normalize.ts";

export type ProductVariantInput = {
  /** Set for a variant that already exists. Unknown IDs are saved as new variants. */
  id?: string;
  attribute: VariantAttribute;
  value: string;
  aliases: string[];
  priceDelta: number;
  /** Null means the variant uses the product stock. */
  stock: number | null;
};

export type ProductInput = {
  name: string;
  description: string | null;
  price: number;
  stock: number;
  aliases: string[];
  variants: ProductVariantInput[];
};

const productSelect = {
  id: true,
  name: true,
  description: true,
  price: true,
  stock: true,
  aliases: true,
  archivedAt: true,
  variants: {
    select: {
      id: true,
      attribute: true,
      value: true,
      aliases: true,
      priceDelta: true,
      stock: true,
    },
    // UUID v7 sorts by creation time, so variants keep the order they were added in.
    orderBy: { id: "asc" },
  },
} satisfies Prisma.ProductSelect;

export type ProductDetails = Prisma.ProductGetPayload<{ select: typeof productSelect }>;

/** Active or archived products of one business with their variants, by name. */
export function listProducts(
  businessId: string,
  db: PrismaClient,
  { archived = false }: { archived?: boolean } = {},
): Promise<ProductDetails[]> {
  return db.product.findMany({
    where: { businessId, archivedAt: archived ? { not: null } : null },
    select: productSelect,
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

/** One product with its variants, or null when this business does not have it. */
export function getProduct(
  businessId: string,
  db: PrismaClient,
  productId: string,
): Promise<ProductDetails | null> {
  return db.product.findFirst({ where: { id: productId, businessId }, select: productSelect });
}

function productData({ name, description, price, stock, aliases }: ProductInput) {
  return {
    name,
    description,
    price,
    stock,
    aliases,
    // Comment matching reads this column, so every write must fill it (DB.md section 3.1).
    aliasesNormalized: buildAliasesNormalized(name, aliases),
  };
}

function variantData({ attribute, value, aliases, priceDelta, stock }: ProductVariantInput) {
  return { attribute, value, aliases, priceDelta, stock };
}

export async function createProduct(
  businessId: string,
  db: PrismaClient,
  input: ProductInput,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: { businessId, ...productData(input) },
      select: { id: true },
    });
    for (const variant of input.variants) {
      await tx.productVariant.create({
        data: { businessId, productId: product.id, ...variantData(variant) },
      });
    }
    return product;
  });
}

/**
 * Replaces the product fields and its variants. Existing variants keep their ID, so old
 * order items still point to them. Returns false when this business has no such product.
 */
export async function updateProduct(
  businessId: string,
  db: PrismaClient,
  productId: string,
  input: ProductInput,
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const updated = await tx.product.updateMany({
      where: { id: productId, businessId },
      data: productData(input),
    });
    if (updated.count === 0) return false;

    const existing = await tx.productVariant.findMany({
      where: { businessId, productId },
      select: { id: true, attribute: true, value: true },
    });
    const existingById = new Map(existing.map((v) => [v.id, v]));
    const kept = input.variants.filter((v) => v.id !== undefined && existingById.has(v.id));
    const keptIds = kept.map((v) => v.id!);

    await tx.productVariant.deleteMany({
      where: { businessId, productId, id: { notIn: keptIds } },
    });

    // Attribute and value are unique per product. Renamed variants first get a temporary
    // value, so two variants can swap names without breaking the constraint halfway.
    for (const variant of kept) {
      const before = existingById.get(variant.id!)!;
      if (before.attribute !== variant.attribute || before.value !== variant.value) {
        await tx.productVariant.update({
          where: { id: before.id, businessId },
          data: { value: before.id },
        });
      }
    }
    for (const variant of input.variants) {
      if (variant.id !== undefined && existingById.has(variant.id)) {
        await tx.productVariant.update({
          where: { id: variant.id, businessId },
          data: variantData(variant),
        });
      } else {
        await tx.productVariant.create({
          data: { businessId, productId, ...variantData(variant) },
        });
      }
    }
    return true;
  });
}

/**
 * Hides a product from lists and comment matching, or brings it back. Products are never
 * deleted (DB.md section 1). Returns false when this business has no such product.
 */
export async function setProductArchived(
  businessId: string,
  db: PrismaClient,
  productId: string,
  archived: boolean,
): Promise<boolean> {
  const updated = await db.product.updateMany({
    where: { id: productId, businessId },
    data: { archivedAt: archived ? new Date() : null },
  });
  return updated.count > 0;
}
