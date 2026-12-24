import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/current-user";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Нов производ | LeadBuddy" };

export default async function NewProductPage() {
  const user = await requireUser();
  // Employees only view the knowledge base (PRD.md section 4).
  if (user.role !== "owner") redirect("/dashboard/products");

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold">Нов производ</h1>
      <ProductForm />
    </div>
  );
}
