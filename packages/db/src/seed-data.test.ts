import { describe, expect, it } from "vitest";
import { BUSINESS_ID, buildSeedData } from "./seed-data.ts";

const data = buildSeedData(new Date("2026-12-15T12:00:00Z"));

describe("seed data", () => {
  it("has the amounts from DB.md section 8", () => {
    expect(data.products).toHaveLength(8);
    expect(data.deliveryZones.map((z) => z.city)).toEqual([
      "Скопје",
      "Куманово",
      "Тетово",
      "Битола",
      "Охрид",
    ]);
    expect(data.promotions).toHaveLength(1);
    expect(data.kbRules.filter((r) => r.type === "faq")).toHaveLength(2);
    expect(data.kbRules.filter((r) => r.type === "never_auto")).toHaveLength(2);
    expect(data.posts).toHaveLength(3);
    expect(data.comments).toHaveLength(20);
    expect(data.commentAnalyses).toHaveLength(20);
    expect(data.leads).toHaveLength(5);
    expect(data.orders).toHaveLength(4);
    expect(new Set(data.orders.map((o) => o.source))).toEqual(new Set(["dm", "order_page"]));
    expect(new Set(data.orders.map((o) => o.status)).size).toBe(4);
  });

  it("has about half Cyrillic and half Latin comments", () => {
    const latin = data.commentAnalyses.filter((a) => a.script === "latin").length;
    expect(latin).toBeGreaterThanOrEqual(8);
    expect(latin).toBeLessThanOrEqual(12);
  });

  it("has no жолти variant, for the missing-variant demo", () => {
    expect(data.variants.some((v) => v.value === "жолти")).toBe(false);
  });

  it("keeps every row in the demo business", () => {
    const tenantRows = [
      ...data.users,
      ...data.products,
      ...data.variants,
      ...data.deliveryZones,
      ...data.promotions,
      ...data.kbRules,
      ...data.posts,
      ...data.comments,
      data.instagramAccount,
      ...data.commentAnalyses,
      ...data.replies,
      ...data.leads,
      ...data.orders,
      ...data.orderItems,
    ];
    expect(tenantRows.every((row) => row.businessId === BUSINESS_ID)).toBe(true);
  });

  it("has a sent reply for exactly the comments that are replied to or hidden", () => {
    const done = data.comments.filter((c) => c.status === "replied" || c.status === "hidden");
    expect(data.replies.map((r) => r.commentId)).toEqual(done.map((c) => c.id));
    expect(data.replies.every((r) => (r.kind === "hide") === (r.text === null))).toBe(true);
  });

  it("uses unique IDs", () => {
    const ids = Object.values(data).flatMap((rows) =>
      Array.isArray(rows) ? rows.map((r) => r.id) : [rows.id],
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("calculates order totals from the knowledge base", () => {
    for (const order of data.orders) {
      const items = data.orderItems.filter((i) => i.orderId === order.id);
      const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
      expect(order.subtotal).toBe(subtotal);
      expect(order.total).toBe(order.subtotal - order.discount + order.deliveryPrice);
      const zone = data.deliveryZones.find((z) => z.id === order.deliveryZoneId);
      expect(order.deliveryPrice).toBe(zone?.price);
      for (const item of items) {
        const product = data.products.find((p) => p.id === item.productId)!;
        const variant = data.variants.find((v) => v.id === item.variantId);
        expect(item.unitPrice).toBe(product.price + (variant?.priceDelta ?? 0));
        expect(item.lineTotal).toBe(item.unitPrice * item.quantity);
      }
    }
  });

  it("writes suggested replies in Cyrillic only", () => {
    for (const a of data.commentAnalyses) {
      if (a.suggestedReply) {
        expect(a.suggestedReply).not.toMatch(/[A-Za-z]/);
      }
    }
  });

  it("sends complaints to a human", () => {
    for (const a of data.commentAnalyses.filter((x) => x.intent === "complaint")) {
      expect(a.needsHuman).toBe(true);
    }
  });
});
