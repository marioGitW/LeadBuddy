"use client";

import { useState } from "react";
import type { DeliveryZoneDetails } from "@leadbuddy/db";
import { Field, toNumber } from "@/components/field";
import { EditButton, FormActions, FormDialog, useSave } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Adds a city, or changes `zone`. */
export function ZoneDialog({ zone }: { zone?: DeliveryZoneDetails }) {
  return (
    <FormDialog
      title={zone ? "Измени град" : "Нов град"}
      trigger={zone ? <EditButton name={zone.city} /> : <Button>Додај град</Button>}
    >
      {(close) => <ZoneForm zone={zone} onSaved={close} />}
    </FormDialog>
  );
}

function ZoneForm({ zone, onSaved }: { zone?: DeliveryZoneDetails; onSaved: () => void }) {
  const [city, setCity] = useState(zone?.city ?? "");
  const [price, setPrice] = useState(zone ? String(zone.price) : "");
  const [deliveryTime, setDeliveryTime] = useState(zone?.deliveryTime ?? "");
  const { save, pending, failure } = useSave(onSaved);
  const errors = failure?.fields ?? {};

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const body = { city, price: toNumber(price), deliveryTime };
    if (zone) save("PUT", `/api/delivery-zones/${zone.id}`, body);
    else save("POST", "/api/delivery-zones", body);
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field id="city" label="Град" hint="На кирилица, на пример: Куманово" error={errors.city}>
        {(field) => <Input {...field} value={city} onChange={(e) => setCity(e.target.value)} />}
      </Field>
      <Field id="price" label="Цена на достава во денари" error={errors.price}>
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
      <Field
        id="deliveryTime"
        label="Време на достава"
        hint="На кирилица, на пример: истиот ден"
        error={errors.deliveryTime}
      >
        {(field) => (
          <Input
            {...field}
            value={deliveryTime}
            onChange={(e) => setDeliveryTime(e.target.value)}
          />
        )}
      </Field>
      <FormActions pending={pending} error={failure?.error} />
    </form>
  );
}
