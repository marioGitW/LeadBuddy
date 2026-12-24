import "server-only";
import type { z } from "zod";
import { type CurrentUser, getCurrentUser } from "@/lib/current-user";

/** Body of every failed API response. `fields` maps an input path ("variants.0.value") to its error. */
export type ApiError = { error: string; fields?: Record<string, string> };

export function apiError(status: number, error: string, fields?: Record<string, string>) {
  return Response.json({ error, fields } satisfies ApiError, { status });
}

/**
 * Wraps a route handler that only the owner may call (TECH.md section 11). The handler gets
 * the user, and must take the business ID from it, never from the request.
 */
export function ownerRoute<Context>(
  handler: (user: CurrentUser, request: Request, context: Context) => Promise<Response>,
) {
  return async (request: Request, context: Context): Promise<Response> => {
    const user = await getCurrentUser();
    if (!user) return apiError(401, "Најавете се повторно.");
    if (user.role !== "owner") return apiError(403, "Само сопственикот може да го направи ова.");
    return handler(user, request, context);
  };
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
