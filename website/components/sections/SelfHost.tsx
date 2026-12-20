import { hosted, links, selfHost, site } from "@/content/site";
import { CopyButton } from "../CopyButton";
import { GitHub } from "../icons";
import { LinkButton, Section, SectionHeading, TextLink } from "../ui";

export function SelfHost() {
  return (
    <Section id="self-host" labelledBy="selfhost-heading">
      <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="min-w-0 lg:col-span-5">
          <SectionHeading id="selfhost-heading">{selfHost.heading}</SectionHeading>
          <p className="mt-6 text-lg leading-relaxed text-fg-muted">{selfHost.body}</p>

          <dl className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {selfHost.points.map((p) => (
              <div key={p.title} className="border-t border-line-strong pt-4">
                <dt className="font-medium">{p.title}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-fg-muted">{p.body}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="min-w-0 lg:col-span-7">
          <div className="overflow-hidden rounded-xl border border-line-strong bg-[#0d1017]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
              <span className="font-mono text-xs whitespace-nowrap text-white/50">Quickstart<span className="hidden sm:inline"> · Docker Compose</span></span>
              <CopyButton text={selfHost.commands.join("\n")} />
            </div>
            <pre className="overflow-x-auto p-5 font-mono text-[0.82rem] leading-7 text-[#dce1ff]">
              <code>
                {selfHost.commands.map((c) => (
                  <span key={c} className="block">
                    <span aria-hidden="true" className="mr-3 text-[#b7c4ff]/50 select-none">$</span>
                    {c}
                  </span>
                ))}
              </code>
            </pre>
          </div>
          <p className="mt-3 text-sm text-fg-subtle">
            Requires Docker and Python 3. For a production server — HTTPS, prebuilt images, backups — follow the{" "}
            <TextLink href={links.deployment}>deployment guide</TextLink>.
          </p>

          <p className="mt-6 text-sm text-fg-muted">
            <span className="text-fg-subtle">Built on </span>
            {selfHost.stack.join(" · ")}
          </p>

          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <LinkButton href={links.repo}>
              <GitHub className="h-4 w-4" />
              View the source
            </LinkButton>
            <LinkButton href={links.quickstart} variant="secondary">Installation docs</LinkButton>
          </div>
          <p className="mt-5 text-sm text-fg-subtle">
            Licensed under the <TextLink href={links.license}>{site.license.name}</TextLink>.
          </p>
        </div>
      </div>

      <div className="mt-16 flex flex-col gap-6 rounded-xl border border-line-strong bg-panel p-6 md:flex-row md:items-center md:justify-between md:gap-12 md:p-8">
        <div className="max-w-2xl">
          <h3 className="text-xl font-medium">{hosted.heading}</h3>
          <p className="mt-2 leading-relaxed text-fg-muted">{hosted.body}</p>
        </div>
        <LinkButton href={hosted.cta.href} variant="secondary" className="shrink-0">{hosted.cta.label}</LinkButton>
      </div>
    </Section>
  );
}
