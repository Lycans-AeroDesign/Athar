import { hero, screenshots } from "@/content/site";
import { ArrowRight, GitHub } from "../icons";
import { BrowserFrame, LinkButton } from "../ui";

export function Hero() {
  const shot = screenshots[0];
  return (
    <section id="top" aria-labelledby="hero-heading" className="pt-32 md:pt-40">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-3xl">
          <h1
            id="hero-heading"
            className="text-[2.5rem] leading-[1.05] font-medium tracking-[-0.03em] text-balance sm:text-6xl lg:text-[4.25rem]"
          >
            {hero.headlineLead} {hero.headlineAccent}
          </h1>
          <p className="mt-6 max-w-[36rem] text-lg leading-[1.6] text-fg-muted md:text-xl md:leading-[1.55]">{hero.body}</p>

          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <LinkButton href={hero.primaryCta.href}>
              <GitHub className="h-4 w-4" />
              {hero.primaryCta.label}
            </LinkButton>
            <LinkButton href={hero.secondaryCta.href} variant="secondary">
              {hero.secondaryCta.label}
              <ArrowRight className="h-4 w-4" />
            </LinkButton>
          </div>

          <p className="mt-6 text-sm text-fg-subtle">
            {hero.specs.map((s, i) => (
              <span key={s}>
                {i > 0 && <span aria-hidden="true"> · </span>}
                {s}
              </span>
            ))}
          </p>
        </div>

        <figure id="product" className="mt-16 scroll-mt-24 md:mt-20">
          <BrowserFrame shot={shot} priority sizes="(min-width: 1152px) 1104px, 100vw" />
          <figcaption className="mt-4 text-sm text-fg-muted">
            <span className="fig">Fig. 1</span>
            {shot.caption} Demo data.
          </figcaption>
        </figure>
      </div>
      <div className="h-24 md:h-32" />
    </section>
  );
}
