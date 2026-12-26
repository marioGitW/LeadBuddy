import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { findBusinessBySlug, getOrderPage } from "@leadbuddy/db";
import { getDb } from "@/lib/db";
import { OrderForm } from "./order-form";

// `cache` makes the title and the page share one query.
const findBusiness = cache((slug: string) => findBusinessBySlug(getDb(), slug));

export async function generateMetadata({ params }: PageProps<"/order/[slug]">): Promise<Metadata> {
  const business = await findBusiness((await params).slug);
  return { title: business ? `Нарачка | ${business.name}` : "Страницата не постои" };
}

/** The public order page, opened from the link in bio. It works without login (AC-O5). */
export default async function OrderPage({ params }: PageProps<"/order/[slug]">) {
  // Prices and stock change, so the page is never saved for the next visitor.
  await connection();
  const { slug } = await params;
  const business = await findBusiness(slug);
  if (!business) notFound();
  const data = await getOrderPage(business.id, getDb(), new Date());
  const canOrder = data.products.length > 0 && data.zones.length > 0;

  return (
    <main className="mx-auto grid max-w-2xl gap-6 p-4 py-8">
      <div>
        <h1 className="text-2xl font-semibold">{business.name}</h1>
        <p className="text-sm text-muted-foreground">
          Изберете производи и внесете каде да ги доставиме. Плаќате при достава.
        </p>
      </div>
      {canOrder ? (
        <OrderForm slug={slug} data={data} />
      ) : (
        <p>Во моментов не може да се нарача преку оваа страница. Пишете ни на Instagram.</p>
      )}
    </main>
  );
}
