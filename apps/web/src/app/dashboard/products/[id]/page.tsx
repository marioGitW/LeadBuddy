import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProduct } from "@leadbuddy/db";
import { z } from "zod";
import { requireOwner } from "@/lib/current-user";
import { getDb } from "@/lib/db";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Измени производ | LeadBuddy" };

export default async function EditProductPage({ params }: PageProps<"/dashboard/products/[id]">) {
  const user = await requireOwner();
  const { id } = await params;
  const product = z.uuid().safeParse(id).success
    ? await getProduct(user.businessId, getDb(), id)
    : null;
  if (!product) notFound();

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold">Измени производ</h1>
      <ProductForm product={product} />
    </div>
  );
}
