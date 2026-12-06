import type { RelatableType } from "@/lib/api/types";
import { RELATABLE_ROUTE_PREFIX } from "@/lib/knowledgeTypes";

// An "@"-mention is stored as a plain markdown link to the item's page -
// `[Motor](/components/<uuid>)` (see MarkdownEditor's selectMention) - so it
// renders anywhere markdown does with no custom syntax. The editor shows it as
// `@Motor` instead (toDisplay) and turns that back into the link on every edit
// (toStorage); this file is that two-way mapping.

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const PREFIX_TO_TYPE = new Map<string, RelatableType>(
  (Object.entries(RELATABLE_ROUTE_PREFIX) as [RelatableType, string][]).map(([type, prefix]) => [prefix, type]),
);

// Longest prefixes first so "/knowledge/articles" isn't shadowed by a shorter one.
const PREFIX_PATTERN = [...PREFIX_TO_TYPE.keys()]
  .sort((a, b) => b.length - a.length)
  .map(escapeRegExp)
  .join("|");

/** An internal item link, e.g. "/components/<id>" -> { type: "component", id }. */
const MENTION_HREF_RE = new RegExp(`^(${PREFIX_PATTERN})/([A-Za-z0-9-]+)/?$`);

export function parseMentionHref(href: string | undefined): { type: RelatableType; id: string } | null {
  if (!href) return null;
  const match = MENTION_HREF_RE.exec(href);
  if (!match) return null;
  const type = PREFIX_TO_TYPE.get(match[1]);
  return type ? { type, id: match[2] } : null;
}

// `[title](href)` where href is an internal item link - not an image (`![..]`),
// and a title without brackets/newlines so it can round-trip through `@title`.
function mentionLinkRegex(): RegExp {
  return new RegExp(`(?<!!)\\[([^\\[\\]\\n]+)\\]\\(((?:${PREFIX_PATTERN})/[A-Za-z0-9-]+/?)\\)`, "g");
}

/** title -> href for every mention shown as `@title` in the current display text. */
export type MentionMap = Map<string, string>;

export function mentionLink(title: string, href: string): string {
  return `[${title}](${href})`;
}

export function canDisplayAsMention(title: string): boolean {
  return title.length > 0 && !/[[\]\n]/.test(title);
}

// Longest titles first, so "@Motor Mount" wins over "@Motor".
function displayMentionRegex(mentions: MentionMap): RegExp {
  const titles = [...mentions.keys()].sort((a, b) => b.length - a.length);
  return new RegExp(`@(${titles.map(escapeRegExp).join("|")})`, "g");
}

export function toStorage(display: string, mentions: MentionMap): string {
  if (mentions.size === 0) return display;
  return display.replace(displayMentionRegex(mentions), (_, title: string) => mentionLink(title, mentions.get(title)!));
}

/** Where each `@title` sits in the display text - the exact spans toStorage
 * turns into links, so the editor can treat them as single atomic tokens. */
export function mentionRanges(display: string, mentions: MentionMap): { start: number; end: number }[] {
  if (mentions.size === 0) return [];
  return Array.from(display.matchAll(displayMentionRegex(mentions)), (m) => ({
    start: m.index,
    end: m.index + m[0].length,
  }));
}

function collapse(storage: string, mentions: MentionMap): string {
  return storage.replace(mentionLinkRegex(), (full, title: string, href: string) =>
    mentions.get(title) === href ? `@${title}` : full,
  );
}

/**
 * Collapses mention links into `@title` for the editor. A title is only
 * collapsed when doing so is lossless: every link with that title points at
 * the same item, and the raw text doesn't already contain a literal "@title"
 * that toStorage would wrongly turn into a link. Anything else stays as the
 * raw link, so toStorage(toDisplay(s).display, mentions) === s always holds.
 */
export function toDisplay(storage: string): { display: string; mentions: MentionMap } {
  const hrefsByTitle = new Map<string, Set<string>>();
  for (const match of storage.matchAll(mentionLinkRegex())) {
    const hrefs = hrefsByTitle.get(match[1]) ?? new Set<string>();
    hrefs.add(match[2]);
    hrefsByTitle.set(match[1], hrefs);
  }
  if (hrefsByTitle.size === 0) return { display: storage, mentions: new Map() };

  const withoutLinks = storage.replace(mentionLinkRegex(), "");
  const mentions: MentionMap = new Map();
  for (const [title, hrefs] of hrefsByTitle) {
    if (hrefs.size === 1 && !withoutLinks.includes(`@${title}`)) {
      mentions.set(title, [...hrefs][0]);
    }
  }

  // Overlapping titles ("Motor" next to " Mount" text vs a "Motor Mount" item)
  // can still confuse the reverse mapping - drop titles until it round-trips.
  for (;;) {
    const display = collapse(storage, mentions);
    if (toStorage(display, mentions) === storage) return { display, mentions };
    const shortest = [...mentions.keys()].sort((a, b) => a.length - b.length)[0];
    if (shortest === undefined) return { display: storage, mentions };
    mentions.delete(shortest);
  }
}

// ---------------------------------------------------------------------------
// Quoted references pasted from outside Athar: `@"Wing Sizing Guide"`. The
// quotes delimit a title with spaces (straight or the curly ones Word/Google
// Docs substitute). MarkdownEditor looks each title up and, on a single exact
// title match, swaps the reference for a real mention - the same result as
// typing "@" and picking the item.

const QUOTED_MENTION_RE = /@["“”]([^"“”\n]+)["“”]/g;

/** Case/whitespace-insensitive form used to compare a reference with a title. */
export function normalizeTitle(title: string): string {
  return title.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

/** The distinct titles referenced as `@"..."` in `text`, in order of appearance. */
export function findQuotedMentions(text: string): string[] {
  const seen = new Map<string, string>();
  for (const match of text.matchAll(QUOTED_MENTION_RE)) {
    const title = match[1].trim();
    if (title && !seen.has(normalizeTitle(title))) seen.set(normalizeTitle(title), title);
  }
  return [...seen.values()];
}

/** The single result whose title equals `title` (normalized), or null when
 * there is none or several (an article and a SOP with the same name). */
export function pickExactMatch<T extends { title: string }>(
  title: string,
  results: T[],
): { match: T | null; ambiguous: boolean } {
  const wanted = normalizeTitle(title);
  const exact = results.filter((result) => normalizeTitle(result.title) === wanted);
  return { match: exact.length === 1 ? exact[0] : null, ambiguous: exact.length > 1 };
}

/** normalized title -> the text that replaces each `@"..."` reference to it. */
export type QuotedReplacements = Map<string, string>;

/** Replaces every `@"..."` whose normalized title has an entry; others stay as written. */
export function applyQuotedReplacements(text: string, replacements: QuotedReplacements): string {
  if (replacements.size === 0) return text;
  return text.replace(QUOTED_MENTION_RE, (full, title: string) => replacements.get(normalizeTitle(title)) ?? full);
}

/**
 * Decides how each resolved reference is written: as `@Title` (shown as a
 * mention chip, stored as a link) when that maps back losslessly - the same
 * check selectMention does - otherwise as the raw `[Title](href)` link, so the
 * stored markdown is never ambiguous. Returns the replacements plus the
 * mentions to add to the editor's map.
 */
export function resolveQuotedMentions(
  display: string,
  existing: MentionMap,
  resolved: { title: string; href: string; reference: string }[],
): { replacements: QuotedReplacements; extra: MentionMap } {
  const replacements: QuotedReplacements = new Map();
  const extra: MentionMap = new Map();
  for (const { title, href, reference } of resolved) {
    const key = normalizeTitle(reference);
    const tryExtra = new Map([...extra, [title, href]]);
    const asMention = new Map([...replacements, [key, `@${title}`]]);
    const candidate = applyQuotedReplacements(display, asMention);
    const lossless =
      canDisplayAsMention(title) &&
      // Already shown as "@Title" for a different item - this one must stay a raw link.
      (existing.get(title) ?? href) === href &&
      toDisplay(toStorage(candidate, new Map([...existing, ...tryExtra]))).display === candidate;
    if (lossless) {
      replacements.set(key, `@${title}`);
      extra.set(title, href);
    } else {
      replacements.set(key, mentionLink(title, href));
    }
  }
  return { replacements, extra };
}
