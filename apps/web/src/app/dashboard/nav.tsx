"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/dashboard", label: "Почетна" },
  { href: "/dashboard/comments", label: "Коментари" },
  { href: "/dashboard/leads", label: "Купувачи" },
  { href: "/dashboard/products", label: "Производи" },
  { href: "/dashboard/delivery", label: "Достава" },
  { href: "/dashboard/promotions", label: "Промоции" },
  { href: "/dashboard/rules", label: "Прашања и теми" },
] as const;

const OWNER_LINKS = [
  { href: "/dashboard/settings", label: "Поставки" },
  { href: "/dashboard/users", label: "Корисници" },
] as const;

export function DashboardNav({ isOwner }: { isOwner: boolean }) {
  const pathname = usePathname();
  const links = isOwner ? [...LINKS, ...OWNER_LINKS] : LINKS;

  return (
    <nav aria-label="Главно мени" className="flex flex-wrap gap-1 text-sm">
      {links.map(({ href, label }) => {
        const active = href === "/dashboard" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 hover:bg-accent",
              active ? "bg-accent font-medium" : "text-muted-foreground",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
