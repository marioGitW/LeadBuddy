// Idempotent demo seed (DB.md section 8). Run with `pnpm db:seed`. Safe to run many times:
// every row has a fixed ID and is upserted, so a second run updates instead of duplicating.

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import { createPrismaClient } from "../src/client.ts";
import { buildSeedData } from "../src/seed-data.ts";

const rootEnv = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

const password = process.env.SEED_OWNER_PASSWORD;
if (!password) {
  throw new Error("SEED_OWNER_PASSWORD is not set. Add it to .env");
}

const prisma = createPrismaClient();

async function main() {
  const data = buildSeedData(new Date());
  const passwordHash = await bcrypt.hash(password!, 10);

  await prisma.$transaction(
    async (tx) => {
      const b = data.business;
      await tx.business.upsert({ where: { id: b.id }, create: b, update: b });

      // Someone may have deleted a demo row in the dashboard and added the same one by hand.
      // It has another ID, so it is removed first. All other rows added by hand stay.
      for (const u of data.users) {
        const { businessId, email } = u;
        await tx.user.deleteMany({ where: { businessId, email, id: { not: u.id } } });
        const row = { ...u, passwordHash };
        await tx.user.upsert({ where: { id: u.id }, create: row, update: row });
      }
      for (const p of data.products) {
        await tx.product.upsert({ where: { id: p.id }, create: p, update: p });
      }
      for (const v of data.variants) {
        const { businessId, productId, attribute, value } = v;
        await tx.productVariant.deleteMany({
          where: { businessId, productId, attribute, value, id: { not: v.id } },
        });
        await tx.productVariant.upsert({ where: { id: v.id }, create: v, update: v });
      }
      for (const z of data.deliveryZones) {
        const { businessId, cityNormalized } = z;
        await tx.deliveryZone.deleteMany({
          where: { businessId, cityNormalized, id: { not: z.id } },
        });
        await tx.deliveryZone.upsert({ where: { id: z.id }, create: z, update: z });
      }
      for (const p of data.promotions) {
        const { businessId, productId, startsAt, endsAt } = p;
        await tx.promotion.deleteMany({
          where: {
            businessId,
            productId,
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
            id: { not: p.id },
          },
        });
        await tx.promotion.upsert({ where: { id: p.id }, create: p, update: p });
      }
      for (const r of data.kbRules) {
        await tx.kbRule.upsert({ where: { id: r.id }, create: r, update: r });
      }
      for (const p of data.posts) {
        await tx.post.upsert({ where: { id: p.id }, create: p, update: p });
      }
      for (const c of data.comments) {
        await tx.comment.upsert({ where: { id: c.id }, create: c, update: c });
      }
      for (const a of data.commentAnalyses) {
        await tx.commentAnalysis.upsert({ where: { id: a.id }, create: a, update: a });
      }
      for (const l of data.leads) {
        await tx.lead.upsert({ where: { id: l.id }, create: l, update: l });
      }
      for (const o of data.orders) {
        await tx.order.upsert({ where: { id: o.id }, create: o, update: o });
      }
      for (const i of data.orderItems) {
        await tx.orderItem.upsert({ where: { id: i.id }, create: i, update: i });
      }
    },
    { timeout: 60_000 },
  );

  console.log(
    `Seeded "${data.business.name}": ${data.products.length} products, ` +
      `${data.comments.length} comments, ${data.leads.length} leads, ${data.orders.length} orders`,
  );
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
