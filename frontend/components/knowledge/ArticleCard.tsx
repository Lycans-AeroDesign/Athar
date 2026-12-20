import { useTranslations } from "next-intl";

import { ItemContextLine } from "@/components/knowledge/ItemContextLine";
import { Icon } from "@/components/ui/Icon";
import { SkeletonRegion, SkeletonText } from "@/components/ui/Skeleton";
import { Link } from "@/i18n/navigation";
import type { ArticleSummary } from "@/lib/api/types";
import { formatRelativeTime } from "@/lib/datetime";
import { formatPersonName, userHref } from "@/lib/format";

import { StatusPill } from "./StatusPill";

export function ArticleCard({ article }: { article: ArticleSummary }) {
  const t = useTranslations("knowledge");
  const authorName = formatPersonName(article.author);

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4 hover:shadow-[0_1px_3px_0_rgba(0,0,0,0.08)] transition-shadow">
      <Link href={`/knowledge/articles/${article.id}`} className="block">
        <div className="flex items-center justify-between mb-2">
          <span className="flex items-center gap-1 font-label-caps text-label-caps text-on-surface-variant">
            <Icon name="menu_book" size={14} />
            {t("article.badgeLabel")}
          </span>
          <div className="flex items-center gap-2">
            {/* Cards only ever showed published articles before the Knowledge
                page's status filter (see [locale]/(protected)/knowledge/page.tsx)
                - now that a draft/rejected/archived one can appear here too, it
                needs its own status called out. */}
            {article.status !== "PUBLISHED" && <StatusPill status={article.status} />}
            <span className="font-mono-sm text-mono-sm text-on-surface-variant">
              {formatRelativeTime(article.updated_at)}
            </span>
          </div>
        </div>
        <h4 className="font-headline-md text-headline-md text-primary mb-1">{article.title}</h4>
        <ItemContextLine category={article.category} collections={article.collection_memberships} className="mb-2" />
        {article.excerpt && (
          <p className="font-body-md text-body-md text-on-surface-variant line-clamp-2 mb-3">{article.excerpt}</p>
        )}
      </Link>
      {/* Outside the article's own <Link> above - nesting a link inside a
          link is invalid HTML and would swallow this click, so the author
          byline gets its own separate link to their profile instead. */}
      {authorName && article.author && (
        <div className="pt-3 border-t border-outline-variant font-body-md text-body-md text-on-surface-variant">
          <Link href={userHref(article.author)} className="hover:text-primary hover:underline transition-colors">
            {t("article.byAuthor", { name: authorName })}
          </Link>
        </div>
      )}
    </div>
  );
}

/**
 * Mirrors ArticleCard (and QuestionCard, which shares its frame: badge + time
 * row, title, one/two body lines, bordered byline). Used wherever the mixed
 * article/question feed loads - Knowledge, the dashboard, contributions.
 */
export function KnowledgeCardSkeleton() {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4">
      <div className="flex items-center justify-between mb-2">
        <SkeletonText variant="label-caps" width="w-20" />
        <SkeletonText variant="mono-sm" width="w-16" />
      </div>
      <SkeletonText variant="headline-md" width="w-3/4" className="mb-1" />
      <SkeletonText lines={2} width="w-full" lastWidth="w-3/5" className="mb-3" />
      <div className="pt-3 border-t border-outline-variant">
        <SkeletonText width="w-1/3" />
      </div>
    </div>
  );
}

export function KnowledgeCardGridSkeleton({ count = 4, gap = "gap-4" }: { count?: number; gap?: "gap-3" | "gap-4" }) {
  return (
    <SkeletonRegion className={`grid grid-cols-1 xl:grid-cols-2 ${gap}`}>
      {Array.from({ length: count }).map((_, index) => (
        <KnowledgeCardSkeleton key={index} />
      ))}
    </SkeletonRegion>
  );
}
