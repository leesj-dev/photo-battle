import Link from "next/link";

import type { OutingLinks } from "@/lib/types";
import { cn } from "@/lib/utils";

export function OutingNav({
  links,
  currentSlug,
}: {
  links: OutingLinks;
  currentSlug: string | null;
}) {
  if (links.past.length === 0) {
    return null;
  }

  const items = [
    ...(links.active ? [{ ...links.active, href: "/" }] : []),
    ...links.past.map((outing) => ({
      ...outing,
      href: `/outings/${encodeURIComponent(outing.slug)}`,
    })),
  ];

  return (
    <nav aria-label="출사 선택" className="border-b border-white/8">
      <ul className="mx-auto flex w-full max-w-7xl gap-2 overflow-x-auto px-4 py-3 sm:px-8">
        {items.map((item) => {
          const isCurrent = item.slug === currentSlug;
          return (
            <li key={item.slug} className="shrink-0">
              <Link
                href={item.href}
                prefetch={false}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors",
                  isCurrent
                    ? "border-white/40 bg-white/10 font-medium text-white"
                    : "border-white/10 text-white/62 hover:text-white",
                )}
              >
                {item.title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
