import bcrypt from "bcryptjs";
import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(200),
});

export type LoginUser = {
  id: string;
  businessId: string;
  email: string;
  name: string;
  role: "owner" | "employee";
  passwordHash: string;
};

export type SessionUser = Omit<LoginUser, "passwordHash">;

/**
 * Checks email and password. Returns the user without the password hash, or null.
 * The lookup is passed in so this can be tested without a database.
 */
export async function verifyCredentials(
  input: unknown,
  findUser: (email: string) => Promise<LoginUser | null>,
): Promise<SessionUser | null> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return null;
  }
  const user = await findUser(parsed.data.email);
  if (!user) {
    return null;
  }
  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) {
    return null;
  }
  const { passwordHash: _passwordHash, ...sessionUser } = user;
  return sessionUser;
}
