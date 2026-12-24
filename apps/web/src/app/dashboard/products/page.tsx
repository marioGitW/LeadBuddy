import type { Metadata } from "next";
import Link from "next/link";
import { listProducts, type ProductDetails } from "@leadbuddy/db";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireUser } from "@/lib/current-user";
import { getDb } from "@/lib/db";
import { formatMkd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ArchiveButton } from "./archive-button";

export const metadata: Metadata = { title: "Производи | LeadBuddy" };

function variantLabel(variant: ProductDetails["variants"][number], price: number): string {
  const details = [
    variant.priceDelta !== 0 ? formatMkd(price + variant.priceDelta) : null,
    variant.stock !== null ? `залиха ${variant.stock}` : null,
  ].filter(Boolean);
  return details.length > 0 ? `${variant.value} (${details.join(", ")})` : variant.value;
}

export default async function ProductsPage({ searchParams }: PageProps<"/dashboard/products">) {
  const user = await requireUser();
  const archived = (await searchParams).archived === "1";
  const products = await listProducts(user.businessId, getDb(), { archived });
  const canEdit = user.role === "owner";

  const tabs = [
    { label: "Активни", href: "/dashboard/products", active: !archived },
    { label: "Архивирани", href: "/dashboard/products?archived=1", active: archived },
  ];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Производи</h1>
          <p className="text-sm text-muted-foreground">
            {canEdit
              ? "Од овие податоци се подготвуваат одговорите на коментарите."
              : "Само сопственикот може да ги менува производите."}
          </p>
        </div>
        {canEdit ? (
          <Button asChild>
            <Link href="/dashboard/products/new">Додај производ</Link>
          </Button>
        ) : null}
      </div>

      <div className="flex gap-4 border-b text-sm">
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 pb-2",
              tab.active
                ? "border-primary font-medium"
                : "border-transparent text-muted-foreground",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {products.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {archived ? "Нема архивирани производи." : "Сѐ уште нема производи."}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Производ</TableHead>
              <TableHead className="text-right">Цена</TableHead>
              <TableHead className="text-right">Залиха</TableHead>
              <TableHead>Варијанти</TableHead>
              {canEdit ? (
                <TableHead>
                  <span className="sr-only">Акции</span>
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.map((product) => (
              <TableRow key={product.id}>
                <TableCell className="min-w-56 whitespace-normal">
                  <div className="font-medium">{product.name}</div>
                  {product.aliases.length > 0 ? (
                    <div className="text-xs text-muted-foreground">
                      {product.aliases.join(", ")}
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatMkd(product.price)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {product.stock > 0 ? (
                    product.stock
                  ) : (
                    <span className="text-destructive">Нема</span>
                  )}
                </TableCell>
                <TableCell className="min-w-48 whitespace-normal">
                  <div className="flex flex-wrap gap-1">
                    {product.variants.map((variant) => (
                      <Badge key={variant.id} variant="secondary">
                        {variantLabel(variant, product.price)}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                {canEdit ? (
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button asChild variant="outline" size="sm">
                        <Link
                          href={`/dashboard/products/${product.id}`}
                          aria-label={`Измени: ${product.name}`}
                        >
                          Измени
                        </Link>
                      </Button>
                      <ArchiveButton
                        productId={product.id}
                        productName={product.name}
                        archived={archived}
                      />
                    </div>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
