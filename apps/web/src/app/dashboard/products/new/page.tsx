import type { Metadata } from "next";
import { requireOwner } from "@/lib/current-user";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Нов производ | LeadBuddy" };

export default async function NewProductPage() {
  await requireOwner();

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold">Нов производ</h1>
      <ProductForm />
    </div>
  );
}
