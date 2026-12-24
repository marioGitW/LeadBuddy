import { setProductArchived, updateProduct } from "@leadbuddy/db";
import { z } from "zod";
import { apiError, ownerRoute, readBody } from "@/lib/api";
import { getDb } from "@/lib/db";
import { archiveSchema, productSchema } from "@/lib/product-schema";

type Context = RouteContext<"/api/products/[id]">;

const notFound = () => apiError(404, "Производот не постои.");

/** Replaces a product and its variants. */
export const PUT = ownerRoute<Context>(async (user, request, { params }) => {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return notFound();
  const body = await readBody(request, productSchema);
  if ("response" in body) return body.response;

  const updated = await updateProduct(user.businessId, getDb(), id, body.data);
  return updated ? Response.json({ id }) : notFound();
});

/** Archives or restores a product. */
export const PATCH = ownerRoute<Context>(async (user, request, { params }) => {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return notFound();
  const body = await readBody(request, archiveSchema);
  if ("response" in body) return body.response;

  const updated = await setProductArchived(user.businessId, getDb(), id, body.data.archived);
  return updated ? Response.json({ id }) : notFound();
});
