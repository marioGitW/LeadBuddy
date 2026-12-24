import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";

export type RegistrationInput = {
  businessName: string;
  /** Address of the order page. It cannot be changed later. */
  slug: string;
  ownerName: string;
  email: string;
  passwordHash: string;
};

export type RegistrationResult =
  { status: "registered" } | { status: "taken"; slug: boolean; email: boolean };

/**
 * Creates a business with its first owner. The settings get the database defaults, so a new
 * business starts at automation level 1 (PRD.md AC-S6). There is no business ID yet, so the
 * two lookups below have no business filter. They only tell whether a value is taken.
 */
export async function registerBusiness(
  db: PrismaClient,
  { businessName, slug, ownerName, email, passwordHash }: RegistrationInput,
): Promise<RegistrationResult> {
  try {
    await db.business.create({
      data: {
        name: businessName,
        slug,
        users: { create: { name: ownerName, email, role: "owner", passwordHash } },
      },
    });
    return { status: "registered" };
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
      throw error;
    }
    const [slugs, emails] = await Promise.all([
      db.business.count({ where: { slug } }),
      db.user.count({ where: { email } }),
    ]);
    return { status: "taken", slug: slugs > 0, email: emails > 0 };
  }
}
