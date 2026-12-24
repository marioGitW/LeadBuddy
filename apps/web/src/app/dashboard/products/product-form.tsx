"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ProductDetails } from "@leadbuddy/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { ApiError } from "@/lib/api";
import { sendJson } from "@/lib/api-client";

// Everything is text while typing. Numbers and lists are read when the form is sent.
type VariantRow = {
  key: string;
  id?: string;
  attribute: "color" | "size";
  value: string;
  aliases: string;
  priceDelta: string;
  stock: string;
};

const splitAliases = (text: string) => text.split(",");
/** Null for an empty field: the server says what is wrong when a number is required. */
const toNumber = (text: string) => (text.trim() === "" ? null : Number(text));

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: (props: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby": string | undefined;
  }) => React.ReactNode;
}) {
  const note = error ?? hint;
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        "aria-invalid": Boolean(error),
        "aria-describedby": note ? `${id}-note` : undefined,
      })}
      {note ? (
        <p
          id={`${id}-note`}
          className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
        >
          {note}
        </p>
      ) : null}
    </div>
  );
}

export function ProductForm({ product }: { product?: ProductDetails }) {
  const router = useRouter();
  const [name, setName] = useState(product?.name ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [price, setPrice] = useState(product ? String(product.price) : "");
  const [stock, setStock] = useState(product ? String(product.stock) : "");
  const [aliases, setAliases] = useState(product?.aliases.join(", ") ?? "");
  const [variants, setVariants] = useState<VariantRow[]>(
    () =>
      product?.variants.map((v) => ({
        key: v.id,
        id: v.id,
        attribute: v.attribute,
        value: v.value,
        aliases: v.aliases.join(", "),
        priceDelta: String(v.priceDelta),
        stock: v.stock === null ? "" : String(v.stock),
      })) ?? [],
  );
  const [nextKey, setNextKey] = useState(1);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const errors = failure?.fields ?? {};

  function addVariant() {
    const attribute = variants.at(-1)?.attribute ?? "color";
    setVariants([
      ...variants,
      { key: `new-${nextKey}`, attribute, value: "", aliases: "", priceDelta: "0", stock: "" },
    ]);
    setNextKey(nextKey + 1);
  }

  function changeVariant(key: string, change: Partial<VariantRow>) {
    setVariants(variants.map((v) => (v.key === key ? { ...v, ...change } : v)));
  }

  function removeVariant(key: string) {
    setVariants(variants.filter((v) => v.key !== key));
    // Field errors are stored by row number, so they would move to the wrong row.
    setFailure(null);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setFailure(null);
    const result = await sendJson(
      product ? "PUT" : "POST",
      product ? `/api/products/${product.id}` : "/api/products",
      {
        name,
        description,
        price: toNumber(price),
        stock: toNumber(stock),
        aliases: splitAliases(aliases),
        variants: variants.map((v) => ({
          id: v.id,
          attribute: v.attribute,
          value: v.value,
          aliases: splitAliases(v.aliases),
          priceDelta: toNumber(v.priceDelta),
          stock: toNumber(v.stock),
        })),
      },
    );
    if (result) {
      setFailure(result);
      setPending(false);
      return;
    }
    router.push(product?.archivedAt ? "/dashboard/products?archived=1" : "/dashboard/products");
    router.refresh();
  }

  return (
    <form onSubmit={save} noValidate className="grid gap-6">
      <Field id="name" label="Име" error={errors.name}>
        {(field) => <Input {...field} value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>

      <Field id="description" label="Опис" error={errors.description}>
        {(field) => (
          <Textarea
            {...field}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        )}
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field id="price" label="Цена во денари" error={errors.price}>
          {(field) => (
            <Input
              {...field}
              type="number"
              min={0}
              step={1}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          )}
        </Field>
        <Field id="stock" label="Залиха" error={errors.stock}>
          {(field) => (
            <Input
              {...field}
              type="number"
              min={0}
              step={1}
              value={stock}
              onChange={(e) => setStock(e.target.value)}
            />
          )}
        </Field>
      </div>

      <Field
        id="aliases"
        label="Други имиња"
        hint="Како купувачите го викаат производот, на кирилица и латиница. Одвојте со запирка, на пример: букет, buket, рози, ruzi"
        error={errors.aliases}
      >
        {(field) => (
          <Input {...field} value={aliases} onChange={(e) => setAliases(e.target.value)} />
        )}
      </Field>

      <fieldset className="grid gap-4">
        <legend className="mb-2 font-medium">Варијанти</legend>
        {variants.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Додајте варијанти ако производот има повеќе бои или големини.
          </p>
        ) : null}
        {variants.map((variant, index) => {
          const id = `variant-${variant.key}`;
          const error = (field: string) => errors[`variants.${index}.${field}`];
          return (
            <div
              key={variant.key}
              role="group"
              aria-label={`Варијанта ${index + 1}`}
              className="grid gap-4 rounded-md border p-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <Field id={`${id}-attribute`} label="Вид" error={error("attribute")}>
                {(field) => (
                  <NativeSelect
                    {...field}
                    value={variant.attribute}
                    onChange={(e) =>
                      changeVariant(variant.key, {
                        attribute: e.target.value as VariantRow["attribute"],
                      })
                    }
                  >
                    <NativeSelectOption value="color">Боја</NativeSelectOption>
                    <NativeSelectOption value="size">Големина</NativeSelectOption>
                  </NativeSelect>
                )}
              </Field>
              <Field id={`${id}-value`} label="Вредност" error={error("value")}>
                {(field) => (
                  <Input
                    {...field}
                    placeholder={variant.attribute === "color" ? "црвени" : "голема"}
                    value={variant.value}
                    onChange={(e) => changeVariant(variant.key, { value: e.target.value })}
                  />
                )}
              </Field>
              <Field
                id={`${id}-delta`}
                label="Разлика во цена"
                hint="Се додава на цената."
                error={error("priceDelta")}
              >
                {(field) => (
                  <Input
                    {...field}
                    type="number"
                    step={1}
                    value={variant.priceDelta}
                    onChange={(e) => changeVariant(variant.key, { priceDelta: e.target.value })}
                  />
                )}
              </Field>
              <Field
                id={`${id}-stock`}
                label="Залиха"
                hint="Празно значи залихата на производот."
                error={error("stock")}
              >
                {(field) => (
                  <Input
                    {...field}
                    type="number"
                    min={0}
                    step={1}
                    value={variant.stock}
                    onChange={(e) => changeVariant(variant.key, { stock: e.target.value })}
                  />
                )}
              </Field>
              <div className="sm:col-span-2 lg:col-span-3">
                <Field id={`${id}-aliases`} label="Други имиња" error={error("aliases")}>
                  {(field) => (
                    <Input
                      {...field}
                      placeholder="crveni, crveno"
                      value={variant.aliases}
                      onChange={(e) => changeVariant(variant.key, { aliases: e.target.value })}
                    />
                  )}
                </Field>
              </div>
              <Button
                type="button"
                variant="outline"
                className="self-end"
                onClick={() => removeVariant(variant.key)}
              >
                Отстрани варијанта
              </Button>
            </div>
          );
        })}
        {errors.variants ? <p className="text-sm text-destructive">{errors.variants}</p> : null}
        <Button type="button" variant="outline" className="justify-self-start" onClick={addVariant}>
          Додај варијанта
        </Button>
      </fieldset>

      {failure ? (
        <p role="alert" className="text-sm text-destructive">
          {failure.error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Се зачувува..." : "Зачувај"}
        </Button>
        <Button asChild variant="ghost">
          <Link href="/dashboard/products">Откажи</Link>
        </Button>
      </div>
    </form>
  );
}
