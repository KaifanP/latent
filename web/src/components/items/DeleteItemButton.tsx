import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { SfIcon } from "@/components/icons/SfIcon";
import { getApiErrorMessage } from "@/lib/api-error-message";
import { useMergeStore } from "@/store/merge-store";

export function DeleteItemButton({
  itemId,
  itemTitle,
  onDeleted,
  variant = "text",
  className,
}: {
  itemId: string;
  itemTitle?: string;
  onDeleted?: () => void;
  variant?: "text" | "corner";
  className?: string;
}) {
  const qc = useQueryClient();
  const { selectedItemIds, setSelectedItemIds, setSessionId } = useMergeStore();
  const deletion = useMutation({
    mutationFn: () => api.deleteItem(itemId),
    onSuccess: async () => {
      if (selectedItemIds.includes(itemId)) {
        setSelectedItemIds(selectedItemIds.filter((id) => id !== itemId));
      }
      // The API removes merge sessions that referenced the deleted item.
      setSessionId(null);
      qc.removeQueries({ queryKey: ["item", itemId] });
      qc.removeQueries({ queryKey: ["chat", itemId] });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["imports"] }),
        qc.invalidateQueries({ queryKey: ["topics"] }),
        qc.invalidateQueries({ queryKey: ["merge-items"] }),
      ]);
      onDeleted?.();
    },
  });

  const confirmDelete = () => {
    const name = itemTitle?.trim() ? `“${itemTitle.trim()}”` : "这条内容";
    if (window.confirm(`确定永久删除${name}吗？相关聊天和整合记录也会被删除。`)) {
      deletion.mutate();
    }
  };

  return (
    <span className={variant === "corner" ? "contents" : "inline-flex flex-col items-end"}>
      <button
        type="button"
        aria-label={variant === "corner" ? "删除这条内容" : undefined}
        title={variant === "corner" ? "删除" : undefined}
        className={className ?? (variant === "corner"
          ? "absolute right-3 top-3 z-10 flex h-7 w-7 items-center justify-center rounded-lg bg-transparent text-text-secondary/55 opacity-0 transition-[color,background-color,opacity,transform] duration-150 hover:bg-red-50 hover:text-red-600 focus-visible:bg-paper-sidebar focus-visible:text-text-primary focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/20 group-hover:opacity-100 group-focus-within:opacity-100 disabled:opacity-40 [@media(hover:none)]:bg-paper-sidebar/70 [@media(hover:none)]:opacity-100"
          : "text-button text-red-700 hover:text-red-800")}
        disabled={deletion.isPending}
        onClick={confirmDelete}
      >
        {variant === "corner" ? (
          deletion.isPending ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" />
          ) : (
            <SfIcon className="h-3.5 w-3.5" aria-hidden="true">
              <line x1="6" y1="6" x2="18" y2="18" />
              <line x1="18" y1="6" x2="6" y2="18" />
            </SfIcon>
          )
        ) : deletion.isPending ? "删除中…" : "删除"}
      </button>
      {deletion.isError && (
        <span
          className={variant === "corner"
            ? "absolute right-3 top-12 z-20 max-w-56 rounded-lg border border-red-100 bg-white px-2.5 py-1.5 text-right text-xs text-red-700 shadow-md"
            : "mt-1 max-w-48 text-right text-xs text-red-700"}
          role="alert"
        >
          {getApiErrorMessage(deletion.error)}
        </span>
      )}
    </span>
  );
}
