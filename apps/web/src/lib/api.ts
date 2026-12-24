import "server-only";
import type { PromotionOverlap } from "@leadbuddy/db";
import { z } from "zod";
import { type CurrentUser, getCurrentUser } from "@/lib/current-user";

/** Body of every failed API response. */
export type ApiError = {
  error: string;
  /** Input path ("variants.0.value") to its error. */
  fields?: Record<string, string>;
  /** Promotions in the way of the one that was sent. The owner decides what happens to them. */
  overlaps?: PromotionOverlap[];
};

export function apiError(status: number, error: string, fields?: Record<string, string>) {
  return Response.json({ error, fields } satisfies ApiError, { status });
}

type Handler<Context> = (
  user: CurrentUser,
  request: Request,
  context: Context,
) => Promise<Response>;

/**
 * Wraps a route handler that every logged-in user may call. The handler gets the user, and
 * must take the business ID from it, never from the request.
 */
export function userRoute<Context>(handler: Handler<Context>) {
  return async (request: Request, context: Context): Promise<Response> => {
    const user = await getCurrentUser();
    if (!user) return apiError(401, "Најавете се повторно.");
    return handler(user, request, context);
  };
}

/** The same, for a route handler that only the owner may call (TECH.md section 11). */
export function ownerRoute<Context>(handler: Handler<Context>) {
  return userRoute<Context>(async (user, request, context) => {
    if (user.role !== "owner") return apiError(403, "Само сопственикот може да го направи ова.");
    return handler(user, request, context);
  });
}

/** The `id` from the URL, or null when it is not a UUID, which PostgreSQL would reject. */
export async function routeId(params: Promise<{ id: string }>): Promise<string | null> {
  const { id } = await params;
  return z.uuid().safeParse(id).success ? id : null;
}

/** Reads and validates a JSON body. On failure `response` is ready to return. */
export async function readBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<{ data: z.output<Schema> } | { response: Response }> {
  const body: unknown = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (parsed.success) return { data: parsed.data };

  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    fields[issue.path.join(".")] ??= issue.message;
  }
  return { response: apiError(400, "Проверете ги означените полиња.", fields) };
}
