import type { PhaseAccessInfo } from "@/lib/phase-access";

export function PhaseAccessNote({ info }: { info: PhaseAccessInfo }) {
  if (info.state === "open") {
    return null;
  }

  return (
    <section className="border-t border-b border-amber-200/18 bg-amber-200/6 px-5 py-5 text-white sm:px-6">
      <p className="text-xs uppercase tracking-widest text-amber-200/80">
        {info.label}
      </p>
      <h2 className="mt-2 text-2xl font-semibold text-white">{info.title}</h2>
      <p className="mt-2 text-sm text-white/68">{info.description}</p>
    </section>
  );
}
