import { registerBusiness } from "@leadbuddy/db";
import { signIn } from "@/auth";
import { apiError, readBody } from "@/lib/api";
import { getDb } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { clientIp, createRateLimit } from "@/lib/rate-limit";
import { registerSchema } from "@/lib/register-schema";

// Anyone may register (PRD.md AC-S13), so one address gets 10 tries in an hour.
const isAllowed = createRateLimit(10, 60 * 60 * 1000);

/** Creates a business with its owner, and logs the owner in. */
export async function POST(request: Request): Promise<Response> {
  const body = await readBody(request, registerSchema);
  if ("response" in body) return body.response;
  // After validation, so typing mistakes do not count. Before hashing, which is slow on purpose.
  if (!isAllowed(clientIp(request))) {
    return apiError(429, "Премногу обиди. Обидете се повторно за еден час.");
  }

  const { businessName, slug, ownerName, email, password } = body.data;
  const result = await registerBusiness(getDb(), {
    businessName,
    slug,
    ownerName,
    email,
    passwordHash: await hashPassword(password),
  });
  if (result.status === "taken") {
    return apiError(409, "Проверете ги означените полиња.", {
      ...(result.slug ? { slug: "Оваа адреса е зафатена." } : {}),
      ...(result.email ? { email: "Оваа е-пошта веќе се користи." } : {}),
    });
  }

  await signIn("credentials", { email, password, redirect: false });
  return new Response(null, { status: 201 });
}
