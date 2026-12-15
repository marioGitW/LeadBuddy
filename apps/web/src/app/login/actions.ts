"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";

export async function login(_previous: string | null, formData: FormData): Promise<string | null> {
  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirectTo: "/dashboard",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return "Погрешна е-пошта или лозинка.";
    }
    // signIn throws a redirect on success, which Next.js must handle.
    throw error;
  }
  return null;
}
