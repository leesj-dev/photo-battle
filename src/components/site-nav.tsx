import Link from "next/link";

import { EVENT_TITLE } from "@/lib/constants";

const links = [
  { href: "/submit", label: "Submit" },
  { href: "/vote", label: "Vote" },
  { href: "/results", label: "Results" },
  { href: "/admin", label: "Admin" },
];

export function SiteNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/8 bg-[#060606]/82 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-6 px-5 py-4 sm:px-8">
        <Link
          href="/"
          className="text-sm font-semibold tracking-[0.35em] text-white uppercase"
        >
          {EVENT_TITLE}
        </Link>
        <nav className="flex items-center gap-2 text-sm text-white/62 sm:gap-5">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-full px-3 py-1.5 transition hover:bg-white/7 hover:text-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
