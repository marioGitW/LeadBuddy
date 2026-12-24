import { createProduct } from "@leadbuddy/db";
import { ownerRoute, readBody } from "@/lib/api";
import { getDb } from "@/lib/db";
import { productSchema } from "@/lib/product-schema";

/** Adds a product with its variants. */
export const POST = ownerRoute(async (user, request) => {
  const body = await readBody(request, productSchema);
  if ("response" in body) return body.response;

  const product = await createProduct(user.businessId, getDb(), body.data);
  return Response.json(product, { status: 201 });
});
