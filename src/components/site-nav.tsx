import Link from "next/link";

import { EVENT_TITLE } from "@/lib/constants";

export function SiteNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/8 bg-[#060606]/82 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-7xl items-center px-5 py-4 sm:px-8">
        <Link
          href="/"
          className="text-sm font-semibold tracking-[0.35em] text-white uppercase"
        >
          {EVENT_TITLE}
        </Link>
      </div>
    </header>
  );
}
