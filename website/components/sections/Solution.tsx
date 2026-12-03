import { solution } from "@/content/site";
import type { IconName } from "@/content/site";
import { Icon } from "../icons";
import { Section, SectionHeading } from "../ui";

/**
 * Records linked to one article in the Athar demo dataset, taken from that
 * article's Related Content panel (see public/screenshots/light-hero.png).
 */
const center = { type: "Article", icon: "article" as IconName, title: "Battery thermal runaway: root cause" };
// In the order the app's Related Content panel lists them: left column first.
const related: { type: string; icon: IconName; title: string }[] = [
  { type: "Article", icon: "article", title: "Battery safety best practices" },
  { type: "Project", icon: "project", title: "Falcon Aircraft 2027" },
  { type: "Component", icon: "component", title: "Bat-Safe charging enclosure" },
  { type: "Component", icon: "component", title: "4S 6000mAh LiPo battery" },
  { type: "Failure", icon: "failure", title: "Thermal runaway in ground test" },
  { type: "SOP", icon: "sop", title: "LiPo handling & charging" },
  { type: "Test", icon: "test", title: "Static thrust test MN5212" },
  { type: "Document", icon: "document", title: "2027 competition rules" },
];

// Two columns of four records, each joined to the article in the middle.
const W = 1000, H = 400;
const NW = 262, NH = 56, ROW = 96, TOP = 32;
const CW = 344, CH = 84, CX = W / 2, CY = TOP + (3 * ROW + NH) / 2;
const ICON = 16, PAD = 14, TEXT_X = PAD + ICON + 12;

function Node({ x, y, w, h, n, main = false }: { x: number; y: number; w: number; h: number; n: typeof center; main?: boolean }) {
  const icon = main ? 20 : ICON;
  return (
    <g>
      <rect
        x={x} y={y} width={w} height={h} rx={main ? 10 : 8}
        fill="var(--panel)"
        stroke={main ? "var(--accent)" : "var(--line-strong)"}
        strokeWidth={main ? 1.5 : 1}
      />
      <Icon name={n.icon} x={x + PAD} y={y + h / 2 - icon / 2} width={icon} height={icon} style={{ color: "var(--accent)" }} />
      <text x={x + (main ? PAD + icon + 12 : TEXT_X)} y={y + h / 2 - (main ? 8 : 6)} fontFamily="var(--font-sans)" fontSize={main ? 12 : 11} fill="var(--fg-subtle)">
        {main ? `${n.type} · ART-FFB3B66F` : n.type}
      </text>
      <text x={x + (main ? PAD + icon + 12 : TEXT_X)} y={y + h / 2 + (main ? 14 : 12)} fontFamily="var(--font-sans)" fontSize={main ? 15 : 13} fontWeight={main ? 500 : 400} fill="var(--fg)">
        {n.title}
      </text>
    </g>
  );
}

function Graph() {
  const left = related.slice(0, 4), right = related.slice(4);
  const lx = 8, rx = W - 8 - NW;
  const cl = CX - CW / 2, cr = CX + CW / 2;
  const rowY = (i: number) => TOP + i * ROW;
  const edge = (x1: number, y1: number, x2: number, y2: number) => {
    const mx = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" aria-hidden="true">
      <g fill="none" stroke="var(--accent)" strokeOpacity={0.4} strokeWidth={1.25}>
        {left.map((_, i) => <path key={`l${i}`} d={edge(lx + NW, rowY(i) + NH / 2, cl, CY)} />)}
        {right.map((_, i) => <path key={`r${i}`} d={edge(cr, CY, rx, rowY(i) + NH / 2)} />)}
      </g>
      <g fill="var(--accent)">
        {left.map((_, i) => <circle key={`ld${i}`} cx={lx + NW} cy={rowY(i) + NH / 2} r={2.5} />)}
        {right.map((_, i) => <circle key={`rd${i}`} cx={rx} cy={rowY(i) + NH / 2} r={2.5} />)}
      </g>
      {left.map((n, i) => <Node key={`ln${i}`} x={lx} y={rowY(i)} w={NW} h={NH} n={n} />)}
      {right.map((n, i) => <Node key={`rn${i}`} x={rx} y={rowY(i)} w={NW} h={NH} n={n} />)}
      <Node x={cl} y={CY - CH / 2} w={CW} h={CH} n={center} main />
    </svg>
  );
}

export function Solution() {
  return (
    <Section id="solution" labelledBy="solution-heading">
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-16">
        <SectionHeading id="solution-heading" className="lg:col-span-5">
          {solution.heading}
        </SectionHeading>
        <div className="lg:col-span-7">
          {solution.body.map((p, i) => (
            <p key={p} className={`text-lg leading-relaxed text-fg-muted ${i > 0 ? "mt-6" : ""}`}>{p}</p>
          ))}
        </div>
      </div>

      <div className="mt-14">
        <figure>
          <div className="relative overflow-hidden rounded-xl border border-line bg-bg-raised">
            <div className="relative hidden p-4 sm:block md:p-8">
              <Graph />
            </div>
            {/* Small screens: the same relationships as a readable list */}
            <div className="relative p-5 sm:hidden">
              <div className="rounded-md border border-accent bg-panel p-4">
                <p className="flex items-center gap-2 text-xs text-fg-subtle">
                  <Icon name={center.icon} className="h-3.5 w-3.5 text-accent" /> Article
                </p>
                <p className="mt-1 font-medium">{center.title}</p>
              </div>
              <ul className="mt-2 ml-4 border-l border-accent/50">
                {related.map((n) => (
                  <li key={n.title} className="relative py-2 pl-5">
                    <span aria-hidden="true" className="absolute top-1/2 left-0 h-px w-4 bg-accent/50" />
                    <span className="flex items-center gap-2 text-xs text-fg-subtle">
                      <Icon name={n.icon} className="h-3.5 w-3.5 text-accent" /> {n.type}
                    </span>
                    <span className="text-sm">{n.title}</span>
                  </li>
                ))}
              </ul>
            </div>
            {/* Screen-reader description of the graph */}
            <p className="sr-only">
              The article &ldquo;{center.title}&rdquo; is linked to: {related.map((n) => `${n.type} “${n.title}”`).join(", ")}.
            </p>
          </div>
          <figcaption className="mt-4 text-sm text-fg-muted">
            <span className="fig">Fig. 3</span>
            {solution.figureCaption}
          </figcaption>
        </figure>
      </div>
    </Section>
  );
}
