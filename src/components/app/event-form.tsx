import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type EventValues = {
  name: string;
  start_date: string;
  date_label: string;
  end_date: string;
  city: string;
  venue: string;
  booth: string;
  shipping_address: string;
  shipping_deadline: string;
  delivery_date: string;
  warehouse_delivery_date: string;
  instructions: string;
};

export const emptyEvent: EventValues = {
  name: "",
  start_date: "",
  date_label: "",
  end_date: "",
  city: "",
  venue: "",
  booth: "",
  shipping_address: "",
  shipping_deadline: "",
  delivery_date: "",
  warehouse_delivery_date: "",
  instructions: "",
};

export function toEventValues(e: Partial<Record<keyof EventValues, string | null>>): EventValues {
  const out = { ...emptyEvent };
  for (const k of Object.keys(emptyEvent) as (keyof EventValues)[]) out[k] = e[k] ?? "";
  return out;
}

export function toEventPatch(v: EventValues) {
  const n = (s: string) => (s.trim() === "" ? null : s.trim());
  return {
    name: v.name.trim(),
    start_date: n(v.start_date),
    date_label: v.start_date ? null : n(v.date_label),
    end_date: n(v.end_date),
    city: n(v.city),
    venue: n(v.venue),
    booth: n(v.booth),
    shipping_address: n(v.shipping_address),
    shipping_deadline: n(v.shipping_deadline),
    delivery_date: n(v.delivery_date),
    warehouse_delivery_date: n(v.warehouse_delivery_date),
    instructions: n(v.instructions),
  };
}

export function EventForm({
  initial,
  submitLabel,
  busy,
  onSubmit,
  compact,
  extra,
}: {
  initial: EventValues;
  submitLabel: string;
  busy?: boolean;
  onSubmit: (v: EventValues) => void;
  compact?: boolean;
  /** Extra fields shown just above the submit button. */
  extra?: ReactNode;
}) {
  const [v, setV] = useState(initial);
  const set = (k: keyof EventValues) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value }));
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!v.name.trim() || (!v.start_date && !v.date_label.trim())) return;
    onSubmit(v);
  }
  return (
    <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
      <Field id="ev-name" label="Event name" className="md:col-span-2">
        <Input id="ev-name" required value={v.name} onChange={set("name")} />
      </Field>
      <Field id="ev-start" label="Start date">
        <Input id="ev-start" type="date" required={!v.date_label.trim()} value={v.start_date} onChange={set("start_date")} />
      </Field>
      <Field id="ev-end" label="End date">
        <Input id="ev-end" type="date" value={v.end_date} onChange={set("end_date")} />
      </Field>
      {!v.start_date ? <Field id="ev-date-label" label="Dates to be confirmed" className="md:col-span-2">
        <Input id="ev-date-label" required={!v.start_date} placeholder="February TBD 2027" value={v.date_label} onChange={set("date_label")} />
        <p className="text-xs text-muted-foreground">Enter the known month and year with TBD, or choose an exact start date above.</p>
      </Field> : null}
      <Field id="ev-city" label="City">
        <Input id="ev-city" value={v.city} onChange={set("city")} />
      </Field>
      <Field id="ev-venue" label="Venue">
        <Input id="ev-venue" value={v.venue} onChange={set("venue")} />
      </Field>
      {compact ? null : (
        <>
          <Field id="ev-booth" label="Booth">
            <Input id="ev-booth" value={v.booth} onChange={set("booth")} />
          </Field>
          <div className="hidden md:block" />
          <Field id="ev-deadline" label="Shipping deadline">
            <Input id="ev-deadline" type="date" value={v.shipping_deadline} onChange={set("shipping_deadline")} />
          </Field>
          <Field id="ev-delivery" label="Required delivery date">
            <Input id="ev-delivery" type="date" value={v.delivery_date} onChange={set("delivery_date")} />
          </Field>
          <Field id="ev-warehouse-delivery" label="Required Advanced Warehouse Delivery">
            <Input id="ev-warehouse-delivery" type="date" value={v.warehouse_delivery_date} onChange={set("warehouse_delivery_date")} />
          </Field>
          <Field id="ev-address" label="Shipping address" className="md:col-span-2">
            <Textarea id="ev-address" rows={3} value={v.shipping_address} onChange={set("shipping_address")} />
          </Field>
          <Field id="ev-instructions" label="Event-specific instructions" className="md:col-span-2">
            <Textarea id="ev-instructions" rows={4} value={v.instructions} onChange={set("instructions")} />
          </Field>
        </>
      )}
      {extra ? <div className="md:col-span-2">{extra}</div> : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={busy}>{submitLabel}</Button>
      </div>
    </form>
  );
}

function Field({ id, label, className, children }: { id: string; label: string; className?: string; children: ReactNode }) {
  return (
    <div className={`grid gap-1.5 ${className ?? ""}`}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
