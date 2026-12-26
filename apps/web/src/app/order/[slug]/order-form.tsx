"use client";

import { useState } from "react";
import type { OrderPageData } from "@leadbuddy/db";
import { calculateOrder } from "@leadbuddy/db/pricing";
import { Field, toNumber } from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { ApiError } from "@/lib/api";
import { requestJson } from "@/lib/api-client";
import { formatMkd } from "@/lib/format";
import { MAX_QUANTITY, type OrderReceipt } from "@/lib/order-schema";
import { ProductCard } from "./product-card";

type CartItem = { productId: string; variantId: string | null; quantity: string };

const CONTACT_FIELDS = [
  { name: "customerName", label: "Име и презиме", type: "text", autoComplete: "name" },
  { name: "phone", label: "Телефон", type: "tel", autoComplete: "tel" },
  { name: "address", label: "Адреса", type: "text", autoComplete: "street-address" },
  {
    name: "igUsername",
    label: "Корисничко име на Instagram",
    type: "text",
    autoComplete: "off",
    hint: "За да знаеме кој нарачува.",
  },
] as const;

export function OrderForm({ slug, data }: { slug: string; data: OrderPageData }) {
  const { products, zones, promotions } = data;
  const [cart, setCart] = useState<CartItem[]>([]);
  const [deliveryZoneId, setDeliveryZoneId] = useState("");
  const [contact, setContact] = useState({
    customerName: "",
    phone: "",
    address: "",
    igUsername: "",
  });
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);

  if (receipt) return <Receipt receipt={receipt} />;

  const errors = failure?.fields ?? {};
  const rows = cart.map((item) => {
    const product = products.find((p) => p.id === item.productId)!;
    const option = product.options.find((o) => o.variantId === item.variantId)!;
    return { ...item, name: product.name, value: option.value, unitPrice: option.price };
  });
  const zone = zones.find((z) => z.id === deliveryZoneId);
  // Only to show the price. The server calculates it again and does not trust this one.
  const prices = calculateOrder(
    rows.map((row) => ({ ...row, quantity: Math.max(0, Math.trunc(Number(row.quantity)) || 0) })),
    promotions,
    zone?.price ?? 0,
  );

  // Errors of the items are linked to their position, so they are cleared when it can change.
  function changeCart(next: CartItem[]) {
    setCart(next);
    setFailure(null);
  }

  function add(productId: string, variantId: string | null) {
    const index = cart.findIndex(
      (item) => item.productId === productId && item.variantId === variantId,
    );
    changeCart(
      index === -1
        ? [...cart, { productId, variantId, quantity: "1" }]
        : cart.map((item, i) =>
            i === index
              ? { ...item, quantity: String(Math.min(MAX_QUANTITY, Number(item.quantity) + 1)) }
              : item,
          ),
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setFailure(null);
    const result = await requestJson<OrderReceipt>("POST", `/api/order-page/${slug}`, {
      items: cart.map((item) => ({ ...item, quantity: toNumber(item.quantity) })),
      deliveryZoneId,
      ...contact,
    });
    setPending(false);
    if ("failure" in result) setFailure(result.failure);
    else setReceipt(result.data);
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-8">
      <section aria-labelledby="products" className="grid gap-3">
        <h2 id="products" className="text-lg font-semibold">
          Производи
        </h2>
        <ul className="divide-y rounded-md border">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              promotions={promotions}
              inCart={prices.lines
                .filter((line) => line.productId === product.id)
                .reduce((sum, line) => sum + line.quantity, 0)}
              onAdd={(variantId) => add(product.id, variantId)}
            />
          ))}
        </ul>
      </section>

      <section aria-labelledby="cart" className="grid gap-3">
        <h2 id="cart" className="text-lg font-semibold">
          Вашата нарачка
        </h2>
        {rows.length === 0 ? (
          <p
            className={errors.items ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
          >
            {errors.items ?? "Сѐ уште нема производи."}
          </p>
        ) : (
          <ul className="divide-y rounded-md border">
            {rows.map((row, index) => {
              const label = row.value ? `${row.name}, ${row.value}` : row.name;
              const error =
                errors[`items.${index}.quantity`] ??
                errors[`items.${index}.productId`] ??
                errors[`items.${index}.variantId`];
              return (
                <li
                  key={`${row.productId}-${row.variantId}`}
                  className="flex flex-wrap items-start justify-between gap-3 p-4"
                >
                  <Field id={`quantity-${index}`} label={label} error={error}>
                    {(field) => (
                      <Input
                        {...field}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={MAX_QUANTITY}
                        className="w-24"
                        value={row.quantity}
                        onChange={(event) =>
                          setCart(
                            cart.map((item, i) =>
                              i === index ? { ...item, quantity: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    )}
                  </Field>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Отстрани: ${label}`}
                    onClick={() => changeCart(cart.filter((_, i) => i !== index))}
                  >
                    Отстрани
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="delivery" className="grid gap-4">
        <h2 id="delivery" className="text-lg font-semibold">
          Достава
        </h2>
        <Field
          id="deliveryZoneId"
          label="Град"
          hint={zone ? `Време на достава: ${zone.deliveryTime}` : undefined}
          error={errors.deliveryZoneId}
        >
          {(field) => (
            <NativeSelect
              {...field}
              value={deliveryZoneId}
              onChange={(event) => setDeliveryZoneId(event.target.value)}
            >
              <NativeSelectOption value="">Изберете град</NativeSelectOption>
              {zones.map((z) => (
                <NativeSelectOption key={z.id} value={z.id}>
                  {z.city} ({formatMkd(z.price)})
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </Field>
        {CONTACT_FIELDS.map(({ name, label, type, autoComplete, ...rest }) => (
          <Field
            key={name}
            id={name}
            label={label}
            hint={"hint" in rest ? rest.hint : undefined}
            error={errors[name]}
          >
            {(field) => (
              <Input
                {...field}
                type={type}
                autoComplete={autoComplete}
                autoCapitalize={name === "igUsername" ? "none" : undefined}
                value={contact[name]}
                onChange={(event) => setContact({ ...contact, [name]: event.target.value })}
              />
            )}
          </Field>
        ))}
      </section>

      <div className="grid gap-4">
        <Prices prices={prices} deliveryKnown={zone !== undefined} />
        {failure ? (
          <p role="alert" className="text-sm text-destructive">
            {failure.error}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Се испраќа..." : "Нарачај"}
        </Button>
      </div>
    </form>
  );
}

function Prices({ prices, deliveryKnown }: { prices: OrderReceipt; deliveryKnown: boolean }) {
  const rows = [
    { label: "Производи", value: formatMkd(prices.subtotal) },
    ...(prices.discount > 0 ? [{ label: "Попуст", value: `-${formatMkd(prices.discount)}` }] : []),
    { label: "Достава", value: deliveryKnown ? formatMkd(prices.deliveryPrice) : "Изберете град" },
  ];
  return (
    <dl className="grid gap-1 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="flex justify-between gap-4">
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className="tabular-nums">{row.value}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-4 border-t pt-2 text-base font-semibold">
        <dt>Вкупно</dt>
        <dd className="tabular-nums">{formatMkd(prices.total)}</dd>
      </div>
    </dl>
  );
}

/** Shows the prices the server saved, in case one changed while the page was open. */
function Receipt({ receipt }: { receipt: OrderReceipt }) {
  return (
    <section role="status" className="grid gap-4 rounded-md border p-4">
      <h2 className="text-lg font-semibold">Ви благодариме, нарачката е примена!</h2>
      <Prices prices={receipt} deliveryKnown />
      <p className="text-sm text-muted-foreground">Плаќате при достава.</p>
    </section>
  );
}
