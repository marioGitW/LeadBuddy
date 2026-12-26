"use client";

import { useState } from "react";
import type { OrderPageData } from "@leadbuddy/db";
import { discountedPrice, promotionFor } from "@leadbuddy/db/pricing";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { formatMkd } from "@/lib/format";

type Product = OrderPageData["products"][number];

/** One product with its variants, its price now, and the button that adds it to the order. */
export function ProductCard({
  product,
  promotions,
  inCart,
  onAdd,
}: {
  product: Product;
  promotions: OrderPageData["promotions"];
  /** Pieces of this product in the order, because the list of them is further down the page. */
  inCart: number;
  onAdd: (variantId: string | null) => void;
}) {
  const { options } = product;
  const [variantId, setVariantId] = useState(
    (options.find((o) => o.inStock) ?? options[0])?.variantId ?? null,
  );
  const option = options.find((o) => o.variantId === variantId);
  if (!option) return null;
  const promotion = promotionFor(product.id, promotions);
  const price = discountedPrice(option.price, promotion);

  return (
    <li className="grid gap-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-medium">{product.name}</h3>
        <p className="tabular-nums">
          {price < option.price ? (
            <>
              <span className="sr-only">Редовна цена: </span>
              <s className="mr-2 text-sm text-muted-foreground">{formatMkd(option.price)}</s>
              <span className="sr-only">Цена со попуст: </span>
            </>
          ) : null}
          {formatMkd(price)}
        </p>
      </div>
      {product.description ? (
        <p className="text-sm text-muted-foreground">{product.description}</p>
      ) : null}
      {promotion ? <Badge variant="secondary">{promotion.title}</Badge> : null}
      <div className="flex flex-wrap items-center gap-2">
        {option.variantId === null ? null : (
          <NativeSelect
            aria-label={`Варијанта: ${product.name}`}
            value={option.variantId}
            onChange={(event) => setVariantId(event.target.value)}
          >
            {options.map((o) => (
              <NativeSelectOption key={o.variantId} value={o.variantId ?? ""} disabled={!o.inStock}>
                {o.value}
                {o.inStock ? "" : " (нема на залиха)"}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={!option.inStock}
          aria-label={`Додај: ${product.name}`}
          onClick={() => onAdd(option.variantId)}
        >
          {option.inStock ? "Додај" : "Нема на залиха"}
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {inCart > 0 ? `Во нарачката: ${inCart}` : null}
        </span>
      </div>
    </li>
  );
}
