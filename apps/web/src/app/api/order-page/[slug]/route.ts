import { createOrderFromPage, findBusinessBySlug, type OrderItemProblem } from "@leadbuddy/db";
import { apiError, readBody } from "@/lib/api";
import { getDb } from "@/lib/db";
import { type OrderReceipt, orderSchema } from "@/lib/order-schema";
import { clientIp, createRateLimit } from "@/lib/rate-limit";

// Buyers do not log in, so one address gets 10 orders in an hour (TECH.md section 11).
const isAllowed = createRateLimit(10, 60 * 60 * 1000);

function problemField(index: number, problem: OrderItemProblem): [string, string] {
  switch (problem.reason) {
    case "unavailable":
      return [`items.${index}.productId`, "Овој производ повеќе не е достапен."];
    case "variant_required":
      return [`items.${index}.variantId`, "Изберете варијанта."];
    case "not_enough_stock":
      return [
        `items.${index}.quantity`,
        problem.available > 0 ? `На залиха има ${problem.available}.` : "Нема на залиха.",
      ];
  }
}

/** An order from the public order page. The business comes from the address of the page. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/order-page/[slug]">,
): Promise<Response> {
  const { slug } = await params;
  const business = await findBusinessBySlug(getDb(), slug);
  if (!business) return apiError(404, "Страницата за нарачки не постои.");
  const body = await readBody(request, orderSchema);
  if ("response" in body) return body.response;
  // After validation, so typing mistakes do not count.
  if (!isAllowed(clientIp(request))) {
    return apiError(429, "Премногу нарачки. Обидете се повторно за еден час.");
  }

  const result = await createOrderFromPage(business.id, getDb(), body.data, new Date());
  switch (result.status) {
    case "unknown_zone":
      return apiError(409, "Проверете ги означените полиња.", {
        deliveryZoneId: "Во овој град повеќе не се доставува.",
      });
    case "wrong_items":
      return apiError(
        409,
        "Проверете ги означените производи.",
        Object.fromEntries([...result.problems].map(([i, problem]) => problemField(i, problem))),
      );
    case "created": {
      const { subtotal, discount, deliveryPrice, total } = result;
      const receipt: OrderReceipt = { subtotal, discount, deliveryPrice, total };
      return Response.json(receipt, { status: 201 });
    }
  }
}
