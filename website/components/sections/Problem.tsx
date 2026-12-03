import { problem } from "@/content/site";
import { Section, SectionHeading } from "../ui";

/**
 * Conceptual diagram: what a team knows across six handovers. Without a shared
 * record it resets each time people leave; with one, it accumulates.
 * Explicitly labelled as illustrative - there is no measured data here.
 */
function HandoverDiagram() {
  const W = 560, H = 240, padL = 16, padR = 16, top = 24, base = 196;
  const seasons = 6;
  const step = (W - padL - padR) / seasons;
  const xs = Array.from({ length: seasons + 1 }, (_, i) => padL + i * step);

  // Sawtooth: rises through each season, collapses at each handover.
  let saw = `M ${xs[0]} ${base}`;
  for (let i = 0; i < seasons; i++) {
    saw += ` L ${xs[i + 1] - 4} ${base - 92} L ${xs[i + 1]} ${base - 30}`;
  }
  // Accumulating: each season builds on the last.
  let acc = `M ${xs[0]} ${base}`;
  for (let i = 0; i < seasons; i++) {
    const y = base - 30 - (i + 1) * 23;
    acc += ` L ${xs[i + 1]} ${Math.max(y, top + 4)}`;
  }

  return (
    <figure>
      <div className="rounded-xl border border-line bg-bg-raised p-5 sm:p-6">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-labelledby="handover-title handover-desc">
        <title id="handover-title">What a team knows across six handovers</title>
        <desc id="handover-desc">
          An illustrative diagram. Without a shared record, team knowledge climbs during each period and drops sharply each
          time people leave. With a shared record, each period builds on the one before.
        </desc>
        {xs.slice(1, -1).map((x) => (
          <line key={x} x1={x} x2={x} y1={top} y2={base} stroke="var(--line-strong)" strokeDasharray="2 4" />
        ))}
        <line x1={padL} x2={W - padR} y1={base} y2={base} stroke="var(--line-strong)" />
        <path d={saw} fill="none" stroke="var(--signal)" strokeWidth={1.6} strokeLinejoin="round" />
        <path d={acc} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" />
        {xs.slice(0, -1).map((x, i) => (
          <text key={x} x={x + step / 2} y={base + 22} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="11" fill="var(--fg-subtle)">
            {i + 1}
          </text>
        ))}
        {xs.slice(1, -1).map((x) => (
          <text key={`g${x}`} x={x} y={top - 8} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--fg-subtle)">
            ▼
          </text>
        ))}
      </svg>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-fg-muted">
          <span className="flex items-center gap-2"><span aria-hidden="true" className="h-0.5 w-5 bg-signal" />Knowledge kept in people</span>
          <span className="flex items-center gap-2"><span aria-hidden="true" className="h-0.5 w-5 bg-accent" />Knowledge kept in a shared record</span>
          <span className="flex items-center gap-2 text-fg-subtle"><span aria-hidden="true" className="text-[0.6rem]">▼</span>Someone graduates, changes role or leaves</span>
        </div>
      </div>
      <figcaption className="mt-4 text-sm text-fg-muted">
        <span className="fig">Fig. 2</span>
        What a team knows across six handovers. Illustrative, not measured.
      </figcaption>
    </figure>
  );
}

export function Problem() {
  return (
    <Section id="problem" labelledBy="problem-heading">
      <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <SectionHeading id="problem-heading">{problem.heading}</SectionHeading>
          <p className="mt-6 text-lg leading-relaxed text-fg-muted">{problem.body}</p>
        </div>
        <div className="lg:col-span-7">
          <HandoverDiagram />
        </div>
      </div>

      <div className="mt-20 grid gap-8 lg:grid-cols-12 lg:gap-16">
        <h3 className="text-lg font-medium lg:col-span-5">What goes missing</h3>
        <ul className="border-t border-line lg:col-span-7">
          {problem.incidents.map((item) => (
            <li key={item.code} className="grid gap-1 border-b border-line py-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-8">
              <span className="font-medium text-fg">{item.title}</span>
              <span className="leading-relaxed text-fg-muted">{item.detail}</span>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
