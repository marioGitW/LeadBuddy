"use client";

import { useState } from "react";
import type { PromotionDetails, PromotionOverlap } from "@leadbuddy/db";
import { Field, toNumber } from "@/components/field";
import { EditButton, FormActions, FormDialog, useSave } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { formatDay } from "@/lib/format";

export type ProductOption = { id: string; name: string };

/** Adds a promotion, or changes `promotion`. `today` is the current day in Skopje. */
export function PromotionDialog({
  promotion,
  products,
  today,
}: {
  promotion?: PromotionDetails;
  products: ProductOption[];
  today: string;
}) {
  return (
    <FormDialog
      title={promotion ? "Измени промоција" : "Нова промоција"}
      trigger={promotion ? <EditButton name={promotion.title} /> : <Button>Додај промоција</Button>}
    >
      {(close) => (
        <PromotionForm promotion={promotion} products={products} today={today} onSaved={close} />
      )}
    </FormDialog>
  );
}

function PromotionForm({
  promotion,
  products,
  today,
  onSaved,
}: {
  promotion?: PromotionDetails;
  products: ProductOption[];
  today: string;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(promotion?.title ?? "");
  const [productId, setProductId] = useState(promotion?.productId ?? "");
  const [discountType, setDiscountType] = useState(
    promotion && promotion.discountAmount !== null ? "amount" : "percent",
  );
  const [discountValue, setDiscountValue] = useState(
    String(promotion?.discountPercent ?? promotion?.discountAmount ?? ""),
  );
  const [startsOn, setStartsOn] = useState(promotion?.startsOn ?? today);
  const [endsOn, setEndsOn] = useState(promotion?.endsOn ?? "");
  const { save, pending, failure, clearFailure } = useSave(onSaved);
  const errors = failure?.fields ?? {};
  const overlaps = failure?.overlaps;

  function send(replaceIds: string[]) {
    const body = {
      title,
      productId: productId || null,
      discountType,
      discountValue: toNumber(discountValue),
      startsOn,
      endsOn,
      replaceIds,
    };
    if (promotion) save("PUT", `/api/promotions/${promotion.id}`, body);
    else save("POST", "/api/promotions", body);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!overlaps) send([]);
  }

  // An archived product is not in the list, but its promotion can still be changed.
  const options =
    promotion?.productId && !products.some((p) => p.id === promotion.productId)
      ? [{ id: promotion.productId, name: promotion.productName ?? "" }, ...products]
      : products;

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      {/* Locked while the owner decides, so the answer is about exactly what is shown. */}
      <fieldset disabled={Boolean(overlaps)} className="grid min-w-0 gap-4">
        <Field id="title" label="Име" hint="На пример: 10% попуст на тулипани" error={errors.title}>
          {(field) => <Input {...field} value={title} onChange={(e) => setTitle(e.target.value)} />}
        </Field>
        <Field
          id="productId"
          label="Производ"
          hint="Промоција за еден производ важи пред промоција за сите производи."
          error={errors.productId}
        >
          {(field) => (
            <NativeSelect
              {...field}
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
            >
              <NativeSelectOption value="">Сите производи</NativeSelectOption>
              {options.map((product) => (
                <NativeSelectOption key={product.id} value={product.id}>
                  {product.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="discountType" label="Вид попуст" error={errors.discountType}>
            {(field) => (
              <NativeSelect
                {...field}
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value)}
              >
                <NativeSelectOption value="percent">Процент (%)</NativeSelectOption>
                <NativeSelectOption value="amount">Износ (ден.)</NativeSelectOption>
              </NativeSelect>
            )}
          </Field>
          <Field id="discountValue" label="Попуст" error={errors.discountValue}>
            {(field) => (
              <Input
                {...field}
                type="number"
                min={1}
                step={1}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
              />
            )}
          </Field>
          <Field id="startsOn" label="Прв ден" error={errors.startsOn}>
            {(field) => (
              <Input
                {...field}
                type="date"
                value={startsOn}
                onChange={(e) => setStartsOn(e.target.value)}
              />
            )}
          </Field>
          <Field id="endsOn" label="Последен ден" error={errors.endsOn}>
            {(field) => (
              <Input
                {...field}
                type="date"
                value={endsOn}
                onChange={(e) => setEndsOn(e.target.value)}
              />
            )}
          </Field>
        </div>
      </fieldset>
      {overlaps ? (
        <OverlapQuestion
          overlaps={overlaps}
          onSwitch={() => send(overlaps.map((overlap) => overlap.id))}
          onBack={clearFailure}
        />
      ) : (
        <FormActions pending={pending} error={failure?.error} />
      )}
    </form>
  );
}

function OverlapQuestion({
  overlaps,
  onSwitch,
  onBack,
}: {
  overlaps: PromotionOverlap[];
  onSwitch: () => void;
  onBack: () => void;
}) {
  return (
    <div role="alert" className="grid gap-3 rounded-md border border-destructive/50 p-4 text-sm">
      <p className="font-medium">Во овој период веќе има промоција. Да се премине на новата?</p>
      <ul className="grid list-disc gap-1 pl-5">
        {overlaps.map((overlap) => (
          <li key={overlap.id}>
            „{overlap.title}“ ({formatDay(overlap.startsOn)} - {formatDay(overlap.endsOn)}){" "}
            {overlap.newEndsOn ? `ќе заврши на ${formatDay(overlap.newEndsOn)}.` : "ќе се избрише."}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onSwitch}>
          Премини на новата
        </Button>
        <Button type="button" variant="outline" onClick={onBack}>
          Назад
        </Button>
      </div>
    </div>
  );
}
