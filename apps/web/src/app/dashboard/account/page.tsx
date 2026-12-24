import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/current-user";
import { ROLE_LABELS } from "@/lib/roles";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Мојата сметка | LeadBuddy" };

export default async function AccountPage() {
  const user = await requireUser();

  return (
    <div className="grid max-w-md gap-6">
      <PageHeader
        title="Мојата сметка"
        description={`${user.name}, ${user.email}, ${ROLE_LABELS[user.role].toLowerCase()}`}
      />
      <PasswordForm email={user.email} />
    </div>
  );
}
