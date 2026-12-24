import type { Metadata } from "next";
import { getBusinessSettings } from "@leadbuddy/db";
import { PageHeader } from "@/components/page-header";
import { requireOwner } from "@/lib/current-user";
import { getDb } from "@/lib/db";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Поставки | LeadBuddy" };

export default async function SettingsPage() {
  const user = await requireOwner();
  const settings = await getBusinessSettings(user.businessId, getDb());

  return (
    <div className="grid gap-6">
      <PageHeader title="Поставки" description="Промените важат од следниот коментар." />
      <SettingsForm settings={settings} />
    </div>
  );
}
