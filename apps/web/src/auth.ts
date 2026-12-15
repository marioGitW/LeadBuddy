import { findUserForLogin } from "@leadbuddy/db";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { verifyCredentials } from "./lib/credentials";
import { getDb } from "./lib/db";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      authorize: (credentials) =>
        verifyCredentials(credentials, (email) => findUserForLogin(getDb(), email)),
    }),
  ],
});
