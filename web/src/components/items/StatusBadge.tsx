import type { ItemStatus } from "@/api/types";

const labels: Record<ItemStatus, string> = {
  pending: "解析中",
  partial: "不完整",
  failed: "失败",
  ready: "就绪",
};

export function StatusBadge({ status }: { status: ItemStatus }) {
  if (status === "ready") return null;

  const tone =
    status === "failed"
      ? "border-[#b42318]/35 text-[#b42318]"
      : status === "partial"
        ? "border-accent/40 text-[#b45309]"
        : "border-text-secondary/40 text-text-secondary";

  return (
    <span
      className={`inline-flex h-[22px] items-center justify-center rounded-full border bg-white/80 px-2 text-[11px] font-medium ${tone}`}
    >
      {labels[status]}
    </span>
  );
}
