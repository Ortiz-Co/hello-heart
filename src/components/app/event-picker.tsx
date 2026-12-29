import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fmtRange } from "@/lib/format";
import { cn } from "@/lib/utils";

type PickerEvent = {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  date_label?: string | null;
  city?: string | null;
  venue?: string | null;
};

/** Searchable event dropdown; lists events in the order given. */
export function EventPicker({
  id,
  events,
  value,
  onChange,
  disabled,
  showDates = false,
}: {
  id: string;
  events: PickerEvent[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  /** Show the dates next to the chosen event's name on the closed dropdown. */
  showDates?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = events.find((e) => e.id === value);
  const dates = (e: PickerEvent) => fmtRange(e.start_date, e.end_date, e.date_label);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          disabled={disabled}
          className="flex h-11 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-sm ring-offset-background focus:outline-hidden focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
        >
          <span className={cn("min-w-0 truncate text-left", !selected && "text-muted-foreground")}>
            {selected ? (showDates ? `${selected.name} · ${dates(selected)}` : selected.name) : "Select a show"}
          </span>
          <ChevronDown className="size-4 shrink-0 opacity-50" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
        <Command
          filter={(itemValue, search) => (itemValue.toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0)}
        >
          <CommandInput placeholder="Search events…" aria-label="Search events" className="text-base md:text-sm" />
          <CommandList>
            <CommandEmpty>No matching events</CommandEmpty>
            <CommandGroup>
              {events.map((e) => (
                <CommandItem
                  key={e.id}
                  value={`${e.name} ${dates(e)} ${e.city ?? ""} ${e.venue ?? ""} ${e.id}`}
                  onSelect={() => {
                    onChange(e.id);
                    setOpen(false);
                  }}
                >
                  <Check className={cn("size-4 shrink-0", e.id === value ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                  <span className="min-w-0">
                    {e.name} <span className="text-muted-foreground">· {dates(e)}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
