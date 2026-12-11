"use client";

import cmake from "highlight.js/lib/languages/cmake";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import matlab from "highlight.js/lib/languages/matlab";

import "katex/dist/katex.min.css";

import { common } from "lowlight";
import { useTranslations } from "next-intl";
import { createContext, isValidElement, useContext, useState, type MouseEvent, type ReactNode } from "react";
import ReactMarkdown, { type Components, type Options } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

import { Tooltip } from "@/components/ui/Tooltip";
import { Link } from "@/i18n/navigation";
import { downloadFile } from "@/lib/api/files";
import { RELATABLE_ICON } from "@/lib/knowledgeTypes";
import { CALLOUT_TYPES, remarkCallouts, type CalloutType } from "@/lib/markdownCallouts";
import { parseMentionHref } from "@/lib/mentions";
import { slugify } from "@/lib/slug";

import { AuthenticatedImage } from "./AuthenticatedImage";
import { Icon } from "./Icon";
import { ImageLightbox } from "./ImageLightbox";
import { MermaidDiagram } from "./MermaidDiagram";

// Matches ImageRenderer's /api/v1/files/ check below: a non-image file uploaded through the editor
// embeds as [filename](/api/v1/files/<id>/download/), the same Bearer-only endpoint
// AuthenticatedImage works around. A plain <a href> is a browser navigation with no Bearer header
// and errors out (backend/files/views.py), so downloads go through apiFetch instead.
const FILE_DOWNLOAD_HREF_PATTERN = /^\/api\/v1\/files\/([^/]+)\/download\/?$/;

// react-markdown gives each fenced ```code block``` to `pre` as a single
// `code` child (react-markdown.dev's "syntax highlighting" recipe - there's
// no `inline` prop to check since react-markdown v9), so extracting the
// copy button's text means walking that child's own children rather than
// reading a prop react-markdown would hand us directly.
function extractText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (node && typeof node === "object" && "props" in node) {
    return extractText((node as { props: { children?: ReactNode } }).props.children);
  }
  return "";
}

// Fenced code with a language tag (```param, ```bash, ...) gives react-markdown's
// `code` child a className="language-xxx" - pulled out here to show as a
// filename-bar-style label above the block, matching the Stitch reference's
// code blocks (which show a literal filename; a fence's language is the
// closest thing standard markdown syntax can express).
function CodeBlock({ children }: { children?: ReactNode }) {
  const t = useTranslations("common");
  const [copied, setCopied] = useState(false);

  const codeElement = Array.isArray(children) ? children[0] : children;
  const codeClassName = isValidElement(codeElement)
    ? (codeElement.props as { className?: string }).className
    : undefined;
  const language = codeClassName?.match(/language-(\w+)/)?.[1];

  if (language === "mermaid") {
    return <MermaidDiagram code={extractText(children)} />;
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(extractText(children));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="rounded-xl border border-outline-variant overflow-hidden mb-4">
      <div className="flex items-center justify-between px-3 py-1.5 bg-surface-container-high border-b border-outline-variant">
        <span className="font-mono-sm text-mono-sm text-on-surface-variant uppercase">{language ?? "code"}</span>
        <Tooltip content={copied ? t("copied") : t("copyCode")}>
          <button
            type="button"
            onClick={handleCopy}
            aria-label={copied ? t("copied") : t("copyCode")}
            className="flex items-center gap-1.5 text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <Icon name={copied ? "check" : "content_copy"} size={16} />
            {copied && <span className="font-label-caps text-label-caps uppercase">{t("copied")}</span>}
          </button>
        </Tooltip>
      </div>
      <pre className="bg-surface-container-low p-4 overflow-x-auto overflow-y-hidden font-mono-sm text-mono-sm text-on-surface-variant [&>code]:bg-transparent [&>code]:p-0 [&>code]:text-on-surface">
        {children}
      </pre>
    </div>
  );
}

interface MarkdownContextValue {
  onCropImage?: (src: string, alt?: string) => void;
  linksInNewTab?: boolean;
  publicFileUrl?: (fileId: string) => string;
}

const MarkdownContext = createContext<MarkdownContextValue>({});

// Files uploaded through the editor embed as ![alt](/api/v1/files/<id>/download/). That endpoint
// is auth-gated (Bearer header only, backend/files/views.py), which a plain <img src> can't send,
// so it's routed through AuthenticatedImage; other URLs render as a normal <img>. Named (not inline
// in COMPONENTS) so the `p` component below can recognize "a paragraph containing only an image"
// and unwrap it. Clicking an image opens it full-screen (ImageLightbox), captioned with its alt
// text when that is a real description. When onCropImage is provided (editor preview), hovering
// or lightbox displays a crop action.
function ImageRenderer({ src, alt }: { src?: string | Blob; alt?: string }) {
  const t = useTranslations("markdown");
  const { onCropImage, publicFileUrl } = useContext(MarkdownContext);
  const [zoomed, setZoomed] = useState(false);
  const caption = imageCaption(alt);

  const cleanSrc = typeof src === "string" ? src.trim() : src;
  if (!cleanSrc) {
    return null;
  }

  if (typeof cleanSrc === "string" && cleanSrc.startsWith("uploading:")) {
    return (
      <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container font-body-sm text-body-sm text-on-surface-variant">
        <Icon name="pending" size={16} className="animate-spin text-primary" />
        <span>{alt || ""}</span>
      </span>
    );
  }

  function renderImage(className: string) {
    const publicFileId =
      publicFileUrl && typeof cleanSrc === "string" ? FILE_DOWNLOAD_HREF_PATTERN.exec(cleanSrc)?.[1] : undefined;
    if (publicFileUrl && publicFileId) {
      // eslint-disable-next-line @next/next/no-img-element -- a share-link file, served without login.
      return <img src={publicFileUrl(publicFileId)} alt={alt ?? ""} className={className} />;
    }
    return typeof cleanSrc === "string" && cleanSrc.startsWith("/api/v1/files/") ? (
      <AuthenticatedImage src={cleanSrc} alt={alt ?? ""} className={className} />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element -- markdown content, not a local/optimizable asset.
      <img src={cleanSrc} alt={alt ?? ""} className={className} />
    );
  }

  const handleCrop = onCropImage && typeof cleanSrc === "string" ? () => onCropImage(cleanSrc, alt) : undefined;

  return (
    <>
      <span className="group relative inline-block max-w-full">
        <Tooltip content={t("zoomImage")}>
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label={t("zoomImage")}
            className="inline-block max-w-full align-top cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:outline-primary"
          >
            {renderImage("rounded-lg max-w-full")}
          </button>
        </Tooltip>
        {handleCrop && (
          <Tooltip content={t("cropImage")}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                handleCrop();
              }}
              aria-label={t("cropImage")}
              className="absolute top-2 end-2 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-inverse-surface/80 hover:bg-inverse-surface text-inverse-on-surface text-label-sm font-label-sm shadow-md transition-opacity opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
            >
              <Icon name="crop" size={14} />
              <span>{t("crop")}</span>
            </button>
          </Tooltip>
        )}
      </span>
      <ImageLightbox open={zoomed} onOpenChange={setZoomed} caption={caption} onCrop={handleCrop}>
        {renderImage("max-w-full max-h-[80vh] object-contain rounded-lg")}
      </ImageLightbox>
    </>
  );
}

// Images uploaded through the editor get their filename as alt text (see
// MarkdownEditor.tsx's uploadAndInsert) - that isn't worth showing as a
// caption, so only alt text that doesn't look like a filename counts.
function imageCaption(alt: string | undefined): string | undefined {
  const trimmed = alt?.trim();
  if (!trimmed || /\.[a-z0-9]{2,5}$/i.test(trimmed)) return undefined;
  return trimmed;
}

// A markdown line that's just `![alt](url)` parses as a <p> containing only an <img> (CommonMark
// has no block image syntax). Rendering that literally nests ImageRenderer's output (an
// AuthenticatedImage has a <span> placeholder) inside a <p>, which is invalid HTML, so a <p> whose
// only real content is an image is unwrapped. Returns that image's alt text (possibly "") or null;
// a standalone image renders as a <figure> with its alt as the caption.
function standaloneImageAlt(children: ReactNode): string | null {
  const nodes = Array.isArray(children) ? children : [children];
  const meaningful = nodes.filter((node) => !(typeof node === "string" && node.trim() === ""));
  const only = meaningful[0];
  if (meaningful.length !== 1 || !isValidElement(only) || only.type !== ImageRenderer) return null;
  return (only.props as { alt?: string }).alt ?? "";
}

// A link to that same auth-gated download endpoint - see
// FILE_DOWNLOAD_HREF_PATTERN above - downloads via apiFetch instead of
// navigating; anything else (an external URL someone pasted or typed by
// hand) renders as a normal <a target="_blank">.
function FileAwareLink({ href, id, children }: { href?: string; id?: string; children?: ReactNode }) {
  const [isDownloading, setIsDownloading] = useState(false);
  const { linksInNewTab, publicFileUrl } = useContext(MarkdownContext);
  const fileId = typeof href === "string" ? FILE_DOWNLOAD_HREF_PATTERN.exec(href)?.[1] : undefined;

  // In-page anchors (footnote references and their back-links) - same tab,
  // and the id is kept since the back-links point at it.
  if (href?.startsWith("#")) {
    return (
      <a href={href} id={id} className="text-primary hover:underline">
        {children}
      </a>
    );
  }

  // An "@"-mention (lib/mentions.ts) - shown as the same "@Title" chip the
  // editor displays, navigating in-app (locale-aware) rather than as an
  // external new-tab link. The editor preview still opens a new tab so
  // clicking one doesn't navigate away from unsaved work.
  const mention = parseMentionHref(href);
  // On a public share page the viewer has no account - show the mention as
  // plain text rather than a link into the app they can't open.
  if (mention && publicFileUrl) {
    return <span className="font-medium text-on-surface">@{children}</span>;
  }
  if (fileId && publicFileUrl) {
    return (
      <a href={publicFileUrl(fileId)} rel="noopener noreferrer" className="text-primary underline hover:no-underline">
        {children}
      </a>
    );
  }
  if (mention && href) {
    return (
      <Link
        href={href}
        target={linksInNewTab ? "_blank" : undefined}
        rel={linksInNewTab ? "noopener" : undefined}
        className="inline-flex max-w-full items-baseline gap-0.5 rounded-md bg-primary/10 px-1.5 text-primary no-underline hover:bg-primary/20 transition-colors align-baseline"
      >
        <Icon name={RELATABLE_ICON[mention.type]} size={14} className="self-center shrink-0" />
        <span className="truncate">@{children}</span>
      </Link>
    );
  }

  if (fileId) {
    return (
      <a
        href={href}
        aria-busy={isDownloading}
        className="text-primary underline hover:no-underline cursor-pointer"
        onClick={(e) => {
          e.preventDefault();
          if (isDownloading) return;
          setIsDownloading(true);
          downloadFile(fileId, extractText(children) || fileId).finally(() => setIsDownloading(false));
        }}
      >
        {children}
      </a>
    );
  }

  return (
    <a href={href} className="text-primary underline hover:no-underline" target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

const HEADING_CLASSES = {
  1: "font-headline-lg text-headline-lg text-on-surface mt-6 mb-3 first:mt-0 scroll-mt-6",
  2: "font-headline-md text-headline-md text-on-surface mt-6 mb-3 first:mt-0 scroll-mt-6",
  3: "font-headline-md text-headline-md text-on-surface mt-5 mb-2 first:mt-0 scroll-mt-6",
} as const;

// id matches lib/toc.ts's extractHeadings() exactly, so the article page's
// table-of-contents links land here. The hover link icon puts that #id in
// the address bar and copies the full URL, for linking straight to a section.
function Heading({ level, children }: { level: 1 | 2 | 3; children?: ReactNode }) {
  const t = useTranslations("markdown");
  const [copied, setCopied] = useState(false);
  const id = slugify(extractText(children));
  const Tag = `h${level}` as const;

  async function handleCopyLink(e: MouseEvent<HTMLAnchorElement>) {
    e.preventDefault();
    window.history.replaceState(window.history.state, "", `#${id}`);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked (e.g. insecure context) - the URL is still updated.
    }
  }

  return (
    <Tag id={id || undefined} className={`group ${HEADING_CLASSES[level]}`}>
      {children}
      {id && (
        <Tooltip content={copied ? t("linkCopied") : t("copySectionLink")}>
          <a
            href={`#${id}`}
            onClick={handleCopyLink}
            aria-label={copied ? t("linkCopied") : t("copySectionLink")}
            className="ms-2 inline-flex align-middle text-on-surface-variant hover:text-primary opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
          >
            <Icon name={copied ? "check" : "link"} size={16} />
          </a>
        </Tooltip>
      )}
    </Tag>
  );
}

// GitHub-alert-style callouts (`> [!NOTE]` etc.) - see lib/markdownCallouts.ts,
// which tags the blockquote with data-callout for this to pick up. Full
// class strings (not built from the type name) so Tailwind sees them.
const CALLOUT_STYLES: Record<CalloutType, { icon: string; box: string; title: string }> = {
  note: { icon: "info", box: "border-callout-note bg-callout-note/10", title: "text-callout-note" },
  tip: { icon: "lightbulb", box: "border-callout-tip bg-callout-tip/10", title: "text-callout-tip" },
  important: {
    icon: "feedback",
    box: "border-callout-important bg-callout-important/10",
    title: "text-callout-important",
  },
  warning: {
    icon: "report_problem",
    box: "border-callout-warning bg-callout-warning/10",
    title: "text-callout-warning",
  },
  caution: { icon: "report", box: "border-callout-caution bg-callout-caution/10", title: "text-callout-caution" },
};

function isCalloutType(value: unknown): value is CalloutType {
  return typeof value === "string" && (CALLOUT_TYPES as readonly string[]).includes(value);
}

function Blockquote({ children, ...props }: { children?: ReactNode; "data-callout"?: string }) {
  const t = useTranslations("markdown");
  const type = props["data-callout"];

  if (!isCalloutType(type)) {
    return (
      <blockquote className="border-s-4 border-outline-variant ps-4 py-1 mb-4 [&>p]:text-on-surface-variant [&>*:last-child]:mb-0">
        {children}
      </blockquote>
    );
  }

  const style = CALLOUT_STYLES[type];
  return (
    <div className={`border-s-4 rounded-e-xl px-4 py-3 mb-4 ${style.box}`}>
      <p className={`flex items-center gap-2 font-label-caps text-label-caps uppercase mb-1.5 ${style.title}`}>
        <Icon name={style.icon} size={16} />
        {t(`callout.${type}`)}
      </p>
      <div className="[&>p]:font-body-md [&>p]:text-body-md [&>*:last-child]:mb-0">{children}</div>
    </div>
  );
}

// Maps markdown elements onto the app's own semantic Tailwind tokens rather
// than the Tailwind Typography `prose` plugin - that plugin isn't installed,
// and its hardcoded color palette would fight this app's CSS-variable-driven
// dark mode (see app/[locale]/globals.css).
const COMPONENTS: Components = {
  h1: ({ children }) => <Heading level={1}>{children}</Heading>,
  // GFM's footnote section carries its own visually-hidden "Footnotes" h2 -
  // kept as-is rather than styled/anchored like a real heading.
  h2: ({ children, id, className }) =>
    className?.includes("sr-only") ? (
      <h2 id={id} className="sr-only">
        {children}
      </h2>
    ) : (
      <Heading level={2}>{children}</Heading>
    ),
  h3: ({ children }) => <Heading level={3}>{children}</Heading>,
  p: ({ children }) => {
    const imageAlt = standaloneImageAlt(children);
    if (imageAlt === null) return <p className="font-body-lg text-body-lg text-on-surface mb-4">{children}</p>;
    const caption = imageCaption(imageAlt);
    return (
      <figure className="mb-4">
        {children}
        {caption && (
          <figcaption className="mt-1.5 font-body-md text-body-md text-on-surface-variant">{caption}</figcaption>
        )}
      </figure>
    );
  },
  a: FileAwareLink,
  // GFM task lists (`- [ ] item`) get className="contains-task-list" - their
  // checkbox replaces the bullet.
  ul: ({ children, className }) => (
    <ul
      className={`${className?.includes("contains-task-list") ? "list-none ps-1" : "list-disc ps-6"} mb-4 space-y-1 font-body-lg text-body-lg text-on-surface`}
    >
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal ps-6 mb-4 space-y-1 font-body-lg text-body-lg text-on-surface">{children}</ol>
  ),
  li: ({ children }) => <li>{children}</li>,
  input: ({ type, checked }) =>
    type === "checkbox" ? (
      <input
        type="checkbox"
        checked={Boolean(checked)}
        disabled
        className="me-2 h-4 w-4 align-middle accent-primary disabled:opacity-100"
      />
    ) : null,
  del: ({ children }) => <del className="line-through text-on-surface-variant">{children}</del>,
  sup: ({ children }) => <sup className="text-[0.75em] leading-none">{children}</sup>,
  // GFM footnotes ([^1]) - rendered as a compact section after the body.
  section: ({ children, ...props }) =>
    "data-footnotes" in props ? (
      <section
        data-footnotes
        className="mt-8 pt-4 border-t border-outline-variant [&_p]:font-body-md [&_p]:text-body-md [&_p]:text-on-surface-variant [&_p]:mb-1 [&_ol]:font-body-md [&_ol]:text-body-md"
      >
        {children}
      </section>
    ) : (
      <section>{children}</section>
    ),
  blockquote: Blockquote,
  hr: () => <hr className="border-outline-variant my-6" />,
  strong: ({ children }) => <strong className="font-bold text-on-surface">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  pre: CodeBlock,
  code: ({ children }) => (
    <code className="bg-surface-container-low text-primary rounded px-1.5 py-0.5 font-mono-sm text-mono-sm">
      {children}
    </code>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto overflow-y-hidden mb-4">
      <table className="w-full border-collapse border border-outline-variant font-body-md text-body-md">
        {children}
      </table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border border-outline-variant bg-surface-container-low px-3 py-2 text-start font-label-caps text-label-caps uppercase text-on-surface-variant">
      {children}
    </th>
  ),
  td: ({ children }) => <td className="border border-outline-variant px-3 py-2 text-on-surface">{children}</td>,
  img: ImageRenderer,
};

const REMARK_PLUGINS: Options["remarkPlugins"] = [remarkGfm, remarkMath, remarkCallouts];

// KaTeX runs with its defaults - notably trust: false, so \href/\url/
// \includegraphics in user content can't produce links or load anything.
// Highlighting only applies to fences that name a language (no
// auto-detection); unknown languages are left as plain text, and mermaid is
// skipped since CodeBlock hands it to MermaidDiagram instead.
const REHYPE_PLUGINS: Options["rehypePlugins"] = [
  rehypeKatex,
  [
    rehypeHighlight,
    {
      languages: { ...common, cmake, dockerfile, matlab },
      // ROS launch files and robot descriptions are XML.
      aliases: { xml: ["launch", "urdf", "xacro", "sdf"] },
      plainText: ["mermaid"],
    },
  ],
];

interface MarkdownProps {
  content: string;
  className?: string;
  /** When supplied (e.g. editor preview), images display a crop trigger and pass
   * their source and alt to this callback. */
  onCropImage?: (src: string, alt?: string) => void;
  /** Open in-app item links (@-mentions) in a new tab - the editor preview,
   * where navigating away would lose unsaved work. */
  linksInNewTab?: boolean;
  /** Public share page (no login): file references resolve to this URL
   * instead of the auth-gated /api/v1/files/ route, and @-mentions render as text. */
  publicFileUrl?: (fileId: string) => string;
}

export function Markdown({ content, className, onCropImage, linksInNewTab, publicFileUrl }: MarkdownProps) {
  return (
    // wrap-break-word (inherited by every block inside) so a long pasted URL or
    // unbroken word wraps instead of pushing past a phone-width screen.
    <MarkdownContext.Provider value={{ onCropImage, linksInNewTab, publicFileUrl }}>
      <div className={`wrap-break-word ${className ?? ""}`}>
        <ReactMarkdown remarkPlugins={REMARK_PLUGINS} rehypePlugins={REHYPE_PLUGINS} components={COMPONENTS}>
          {content}
        </ReactMarkdown>
      </div>
    </MarkdownContext.Provider>
  );
}
