import { features, links, roadmap } from "@/content/site";
import { Icon } from "../icons";
import { Section, SectionHeading, TextLink } from "../ui";

export function Features() {
  return (
    <Section id="features" labelledBy="features-heading">
      <div className="max-w-3xl">
        <SectionHeading id="features-heading">What Athar does today.</SectionHeading>
        <p className="mt-6 text-lg leading-relaxed text-fg-muted">
          These modules are built, tested and running in Athar today. Planned work is listed separately below.
        </p>
      </div>

      <div className="mt-16">
        {features.map((group) => (
          <div key={group.id} className="grid gap-8 border-t border-line py-12 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-4">
              <h3 className="text-xl font-medium">{group.label}</h3>
              <p className="mt-2 leading-relaxed text-fg-muted">{group.summary}</p>
            </div>
            <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:col-span-8">
              {group.items.map((item) => (
                <li key={item.title}>
                  <h4 className="flex items-center gap-2.5 font-medium text-fg">
                    <Icon name={item.icon} className="h-4 w-4 shrink-0 text-fg-subtle" />
                    {item.title}
                  </h4>
                  <p className="mt-2 text-[0.94rem] leading-relaxed text-fg-muted">{item.body}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="grid gap-8 border-t border-line pt-12 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-4">
          <h3 className="text-xl font-medium">Planned, not available yet</h3>
          <p className="mt-2 leading-relaxed text-fg-muted">
            On the roadmap, not in Athar today. <TextLink href={links.vision}>Read the full roadmap</TextLink>
          </p>
        </div>
        <ul className="grid gap-x-10 gap-y-3 text-fg-muted sm:grid-cols-2 lg:col-span-8">
          {roadmap.map((r) => (
            <li key={r} className="border-b border-line pb-3">
              {r}
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
