/**
 * A rough plain-text version of a markdown snippet, for one- or two-line
 * previews on cards (e.g. a collection's description on the list-page shelf).
 * Not a parser: it drops the common syntax so a preview doesn't show stray
 * `#`, `**` or link targets; the full page still renders the real markdown.
 */
export function markdownExcerpt(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ") // fenced code blocks
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ") // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // links -> their text
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "") // headings, quotes, list markers
    .replace(/[*_~`]+/g, "") // emphasis / inline code markers
    .replace(/\s+/g, " ")
    .trim();
}
