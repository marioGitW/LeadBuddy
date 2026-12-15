import type { NextAuthConfig } from "next-auth";
import type { Role } from "./types/next-auth";

// Shared by the proxy and the full auth setup. Must not import the database.
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  // The app runs behind a Cloudflare tunnel with a changing host name.
  trustHost: true,
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const isLoggedIn = Boolean(auth?.user);
      if (request.nextUrl.pathname.startsWith("/dashboard")) {
        return isLoggedIn;
      }
      if (request.nextUrl.pathname === "/login" && isLoggedIn) {
        return Response.redirect(new URL("/dashboard", request.nextUrl));
      }
      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.businessId = user.businessId;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.sub ?? "";
      // Set by the jwt callback above at login.
      session.user.businessId = token.businessId as string;
      session.user.role = token.role as Role;
      return session;
    },
  },
} satisfies NextAuthConfig;
