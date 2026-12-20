"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ShareDialog, type PublicLinkTarget } from "@/components/knowledge/ShareDialog";
import { Link } from "@/i18n/navigation";
import { createBookmark, deleteBookmark } from "@/lib/api/bookmarks";
import type { RelatableType } from "@/lib/api/types";
import { useHasPermission } from "@/lib/auth/permissions";
import { errorMessage } from "@/lib/errors";
import { useOrganization } from "@/lib/organization/OrganizationProvider";
import { toast } from "@/lib/toast";

import { Button } from "./Button";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";
import { Menu, type MenuItemConfig } from "./Menu";

interface DetailActionsProps {
  bookmark?: {
    type: RelatableType;
    objectId: string;
    /** The item's own bookmark_id from its Detail payload - null if not bookmarked. */
    bookmarkId: string | null;
  };
  share?: {
    title: string;
    /** Articles/SOPs: when the organization allows public links and the viewer may create them,
     * sharing opens ShareDialog instead of sharing the page's own URL. */
    publicLink?: PublicLinkTarget;
  };
  /** The one action that stays a full button at every width. */
  edit?: { label: string; href?: string; onSelect?: () => void };
  /** Less used actions (archive, move to trash) - always behind the "more" button. */
  menuItems?: MenuItemConfig[];
}

/** The actions at the top of every detail page: Edit as the one main button, bookmark and share
 * beside it where there's room, and everything else in a "more" menu. Pass `key={item.id}` so
 * moving to another item starts from its own bookmark state. */
export function DetailActions({ bookmark, share, edit, menuItems = [] }: DetailActionsProps) {
  const t = useTranslations("common");
  const { settings } = useOrganization();
  const canCreatePublicLinks = useHasPermission("share_link.create");
  const [bookmarkId, setBookmarkId] = useState(bookmark?.bookmarkId ?? null);
  const [isBookmarking, setIsBookmarking] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const publicLink = settings?.share_links_enabled && canCreatePublicLinks ? share?.publicLink : undefined;

  async function toggleBookmark() {
    if (!bookmark || isBookmarking) return;
    setIsBookmarking(true);
    try {
      if (bookmarkId) {
        await deleteBookmark(bookmarkId);
        setBookmarkId(null);
        toast({ message: t("bookmarkRemoved") });
      } else {
        setBookmarkId((await createBookmark(bookmark.type, bookmark.objectId)).id);
        toast({ message: t("bookmarkAdded") });
      }
    } catch (err) {
      toast({ message: errorMessage(err), tone: "error" });
    } finally {
      setIsBookmarking(false);
    }
  }

  async function handleShare() {
    if (!share) return;
    if (publicLink) {
      setShareOpen(true);
      return;
    }
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: share.title, url });
      } catch {
        // User dismissed the share sheet - not an error.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast({ message: t("copiedLink") });
    } catch (err) {
      toast({ message: errorMessage(err), tone: "error" });
    }
  }

  const bookmarkLabel = bookmarkId ? t("bookmarked") : t("bookmark");
  // With nothing to edit, a reader's phone still gets bookmark as its one visible action.
  const bookmarkInMenu = Boolean(edit);
  const items: MenuItemConfig[] = [
    ...(bookmark && bookmarkInMenu
      ? [{ label: bookmarkLabel, icon: "bookmark", onSelect: toggleBookmark, narrowOnly: true }]
      : []),
    ...(share ? [{ label: t("share"), icon: "share", onSelect: handleShare, narrowOnly: true }] : []),
    ...menuItems,
  ];

  const editButton = edit && (
    <Button variant="secondary" onClick={edit.onSelect}>
      <Icon name="edit" size={16} />
      {edit.label}
    </Button>
  );

  return (
    <div className="flex items-center gap-2 shrink-0">
      {bookmark && (
        <IconButton
          icon="bookmark"
          iconFilled={bookmarkId !== null}
          variant="secondary"
          aria-label={bookmarkLabel}
          aria-pressed={bookmarkId !== null}
          disabled={isBookmarking}
          onClick={toggleBookmark}
          className={bookmarkInMenu ? "max-sm:hidden" : ""}
        />
      )}
      {share && (
        <IconButton
          icon="share"
          variant="secondary"
          aria-label={t("share")}
          onClick={handleShare}
          className="max-sm:hidden"
        />
      )}
      {edit?.href ? <Link href={edit.href}>{editButton}</Link> : editButton}
      {items.length > 0 && (
        <Menu
          trigger={
            <IconButton
              icon="more_horiz"
              variant="secondary"
              aria-label={t("moreActions")}
              className={menuItems.length === 0 ? "sm:hidden" : ""}
            />
          }
          items={items}
        />
      )}
      {publicLink && <ShareDialog open={shareOpen} onOpenChange={setShareOpen} target={publicLink} />}
    </div>
  );
}
