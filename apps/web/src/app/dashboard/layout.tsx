import Link from "next/link";
import { signOut } from "@/auth";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/current-user";
import { DashboardNav } from "./nav";

export default async function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await requireUser();

  async function logout() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b px-6 py-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <span className="font-semibold">LeadBuddy</span>
          <DashboardNav isOwner={user.role === "owner"} />
        </div>
        <div className="flex items-center gap-4 text-sm">
          <Link href="/dashboard/account" className="text-muted-foreground hover:underline">
            {user.name}
          </Link>
          <form action={logout}>
            <Button type="submit" variant="outline" size="sm">
              Одјава
            </Button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-6">{children}</main>
    </div>
  );
}
