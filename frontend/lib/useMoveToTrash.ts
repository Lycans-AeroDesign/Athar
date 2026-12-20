import { useTranslations } from "next-intl";

import { useRouter } from "@/i18n/navigation";
import { restoreFromTrash } from "@/lib/api/trash";
import { useAuth } from "@/lib/auth/AuthProvider";
import { errorMessage } from "@/lib/errors";
import { ITEM_ROUTE_PREFIX } from "@/lib/knowledgeTypes";
import { listHref } from "@/lib/listFilters";
import { forgetRecentItem, type RecentItem } from "@/lib/recentItems";
import { toast } from "@/lib/toast";

interface MoveToTrashOptions {
  item: RecentItem;
  /** The type's own delete call; errors are left to the caller to show. */
  remove: () => Promise<unknown>;
  /** The list to go back to afterwards. */
  returnTo: string;
}

/** Deletes an item from its detail page: back to the list, with a toast that can undo it. The API
 * lets whoever trashed an item restore it, so Undo needs no extra permission. */
export function useMoveToTrash() {
  const t = useTranslations("common");
  const router = useRouter();
  const { user } = useAuth();

  return async function moveToTrash({ item, remove, returnTo }: MoveToTrashOptions) {
    await remove();
    if (user) forgetRecentItem(user.id, item.type, item.id);
    router.push(listHref(returnTo));

    async function undo() {
      try {
        await restoreFromTrash(item.type, item.id);
        router.push(`${ITEM_ROUTE_PREFIX[item.type]}/${item.id}`);
        toast({ message: t("restoredItem", { title: item.title }) });
      } catch (err) {
        toast({ message: errorMessage(err), tone: "error" });
      }
    }
    toast({
      message: t("movedToTrash", { title: item.title }),
      action: { label: t("undo"), onAction: () => void undo() },
    });
  };
}
