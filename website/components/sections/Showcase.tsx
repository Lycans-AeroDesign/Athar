"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { asset, phones, screenshots } from "@/content/site";
import { BrowserFrame, Section, SectionHeading } from "../ui";

export function Showcase() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  // WAI-ARIA tabs: arrow keys move focus and selection, Home/End jump.
  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    const n = screenshots.length;
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % n;
    else if (e.key === "ArrowLeft") next = (i - 1 + n) % n;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    if (next < 0) return;
    e.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  };

  return (
    <Section id="showcase" labelledBy="showcase-heading">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <SectionHeading id="showcase-heading" className="max-w-2xl">
          The real application, with demo data.
        </SectionHeading>
        <p className="max-w-sm text-fg-muted">
          Unedited screenshots from an Athar instance seeded with a fictional team&rsquo;s records.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Screenshots"
        className="mt-10 -mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0"
      >
        {screenshots.map((s, i) => (
          <button
            key={s.id}
            ref={(el) => { tabs.current[i] = el; }}
            role="tab"
            type="button"
            id={`tab-${s.id}`}
            aria-selected={active === i}
            aria-controls={`panel-${s.id}`}
            tabIndex={active === i ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={`relative shrink-0 px-3.5 py-3 text-sm whitespace-nowrap transition-colors ${
              active === i ? "text-fg" : "text-fg-subtle hover:text-fg-muted"
            }`}
          >
            {s.label}
            <span
              aria-hidden="true"
              className={`absolute inset-x-2 -bottom-px h-0.5 transition-colors ${active === i ? "bg-accent" : "bg-transparent"}`}
            />
          </button>
        ))}
      </div>

      {screenshots.map((s, i) => (
        <div
          key={s.id}
          role="tabpanel"
          id={`panel-${s.id}`}
          aria-labelledby={`tab-${s.id}`}
          hidden={active !== i}
          tabIndex={0}
          className="mt-8 rounded-lg"
        >
          <BrowserFrame shot={s} />
          <p className="mt-4 text-sm text-fg-muted">
            <span className="fig">Fig. 4.{i + 1}</span>
            {s.caption}
          </p>
        </div>
      ))}

      {/* Mobile view */}
      <div className="mt-24 grid items-center gap-10 md:grid-cols-12">
        <div className="md:col-span-5">
          <h3 className="text-2xl font-medium tracking-[-0.01em]">Works on a phone, too.</h3>
          <p className="mt-4 max-w-lg leading-relaxed text-fg-muted">
            The interface is responsive, so you can check a procedure at the test stand, or report a failure with a photo while
            it is still in front of you. Arabic users get the full interface in Arabic with a right-to-left layout.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:gap-8 md:col-span-6 md:col-start-7">
          {phones.map((phone, i) => (
            <figure key={phone.src}>
              <div
                className="mx-auto w-full max-w-[260px] overflow-hidden rounded-[1.5rem] border-[5px] border-panel bg-panel ring-1 ring-line-strong sm:rounded-[2rem] sm:border-[6px]"
                style={{ boxShadow: "var(--shot-shadow)" }}
              >
                <Image
                  src={asset(phone.src)}
                  width={1170}
                  height={2532}
                  sizes="(min-width: 640px) 260px, 45vw"
                  alt={phone.alt}
                  className="block h-auto w-full rounded-[1.2rem] sm:rounded-[1.6rem]"
                />
              </div>
              <figcaption className="mt-4 text-center text-sm text-fg-muted">
                <span className="fig">Fig. {5 + i}</span>
                {phone.caption}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </Section>
  );
}
