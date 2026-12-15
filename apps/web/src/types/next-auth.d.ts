import type { DefaultSession } from "next-auth";

export type Role = "owner" | "employee";

declare module "next-auth" {
  interface User {
    businessId: string;
    role: Role;
  }

  interface Session {
    user: {
      id: string;
      businessId: string;
      role: Role;
    } & DefaultSession["user"];
  }
}
