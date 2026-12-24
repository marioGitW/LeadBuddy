import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/current-user";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Најава | LeadBuddy" };

export default async function LoginPage() {
  // Checked here and not in the proxy: a removed user still has a valid session cookie, and
  // the proxy would send them back to the dashboard in a loop.
  if (await getCurrentUser()) redirect("/dashboard");

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>LeadBuddy</CardTitle>
          <CardDescription>
            Најавете се на вашата сметка, или{" "}
            <Link href="/register" className="underline underline-offset-4">
              регистрирајте нов бизнис
            </Link>
            .
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  );
}
