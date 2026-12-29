import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearch } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { shopAccessQuery } from "@/lib/shop-queries";
import { lockShop } from "@/lib/shop.functions";
import { clearShopPass } from "@/lib/shop-pass";
import { useShopUser } from "@/lib/shop-user";
import type { ShopAccess } from "@/lib/shop-types";

/** Top-bar chip for whoever is shopping, with a Log out that locks the shop again. */
export function ShopUserMenu({ clientId }: { clientId: string }) {
  const { data: access } = useQuery(shopAccessQuery(clientId));
  const user = useShopUser();
  const { fresh } = useSearch({ strict: false });
  const router = useRouter();
  const queryClient = useQueryClient();
  const lock = useServerFn(lockShop);
  const [busy, setBusy] = useState(false);

  if (!access?.unlocked || fresh) return null;
  const name = user?.clientId === clientId ? user.name : null;

  async function logOut() {
    setBusy(true);
    // Save the open cart first, while this browser can still reach the shop.
    if (user?.clientId === clientId) user.flush();
    try {
      await lock({ data: { clientId } });
    } catch (e) {
      console.error("locking shop failed", e);
    }
    clearShopPass(clientId);
    queryClient.setQueryData(shopAccessQuery(clientId).queryKey, (prev: ShopAccess | null | undefined) =>
      prev ? { ...prev, unlocked: false } : prev,
    );
    queryClient.removeQueries({ queryKey: ["shop", "catalog", clientId] });
    await router.invalidate();
    setBusy(false);
    toast.success("You're logged out. Your cart is saved for next time.");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex min-w-0 items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-3 text-sm font-medium text-foreground hover:bg-muted"
        aria-label={name ? `Account menu for ${name}` : "Account menu"}
      >
        <span className="grid size-8 place-items-center rounded-full bg-muted text-muted-foreground">
          <UserRound className="size-4" aria-hidden="true" />
        </span>
        <span className="hidden max-w-40 truncate sm:inline">{name ?? "Guest"}</span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <span className="block text-xs text-muted-foreground">Shopping as</span>
          <span className="block truncate font-semibold">{name ?? "No name picked yet"}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={busy} onSelect={() => void logOut()}>
          <LogOut /> {busy ? "Logging out…" : "Log out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
