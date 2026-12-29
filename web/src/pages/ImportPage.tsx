import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "@/api/client";
import type { Item, MissingKind } from "@latent/contracts";
import { getApiErrorMessage } from "@/lib/api-error-message";
import { CompleteForm } from "@/components/items/CompleteForm";
import { DeleteItemButton } from "@/components/items/DeleteItemButton";
import { SfIcon } from "@/components/icons/SfIcon";
import { StatusBadge } from "@/components/items/StatusBadge";
import { GlanceWidget, widgetClass } from "@/components/ui/Widget";
import { completeFields, missingSummary, missingTaskLabel } from "@/lib/missing-tasks";
import { resolveMediaUrl } from "@/lib/media-url";
import { cn, formatPlatform, formatRelativeTime } from "@/lib/utils";

function ImportRow({
  item,
  delay = 0,
  highlighted = false,
  forceOpen = false,
  onResolved,
}: {
  item: Item;
  delay?: number;
  highlighted?: boolean;
  forceOpen?: boolean;
  onResolved?: (item: Item) => void;
}) {
  const qc = useQueryClient();
  const rowRef = useRef<HTMLDivElement>(null);
  const [showComplete, setShowComplete] = useState(forceOpen);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (forceOpen) setShowComplete(true);
  }, [forceOpen]);
  useEffect(() => {
    if (highlighted) rowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlighted]);
  const retry = useMutation({
    mutationFn: () => api.retryItem(item.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["imports"] }),
  });
  const complete = useMutation({
    mutationFn: (body: Parameters<typeof api.completeItem>[1]) =>
      api.completeItem(item.id, body),
    onSuccess: (updated) => {
      const next = missingSummary(updated);
      setNotice(next);
      setShowComplete(updated.status !== "ready");
      onResolved?.(updated);
      qc.invalidateQueries({ queryKey: ["imports"] });
    },
  });

  const title =
    item.status === "pending"
      ? "正在读取内容…"
      : item.status === "failed"
        ? "未能读取这篇内容"
        : item.title || item.url || item.id;
  const thumb = resolveMediaUrl(item.media?.[0]?.url);

  return (
    <div
      ref={rowRef}
      className={widgetClass({
        size: "md",
        interactive: true,
        className: cn(
          "widget-enter group p-4 sm:p-5 hover:-translate-y-0.5",
          highlighted && "ring-2 ring-accent/50",
        ),
      })}
      style={{ animationDelay: `${delay}ms` }}
    >
      <DeleteItemButton itemId={item.id} itemTitle={item.title} variant="corner" />
      <div className="flex flex-wrap items-center gap-y-3">
        <Link to={`/items/${item.id}`} className="flex min-w-0 flex-1 items-center">
          <div className="mr-4 flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-paper-sidebar">
            {thumb ? (
              <img src={thumb} alt="" className="h-full w-full object-cover opacity-80" />
            ) : item.status === "pending" ? (
              <SfIcon className="h-5 w-5 text-gray-400">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </SfIcon>
            ) : (
              <SfIcon className="h-5 w-5 text-gray-400">
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </SfIcon>
            )}
          </div>
          <div className="min-w-0">
            <div className="mb-1 truncate text-[15px] font-medium">{title}</div>
            <div className="caption">
              {formatPlatform(item.url)} · {formatRelativeTime(item.created_at || "")}
            </div>
            {item.missing.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {item.missing.map((kind) => (
                  <span key={kind} className="rounded-full bg-paper px-2 py-0.5 text-[11px] text-text-secondary">
                    {missingTaskLabel(kind, item)}
                  </span>
                ))}
              </div>
            )}
          </div>
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-1 pr-9">
          <StatusBadge status={item.status} />
          {(item.status === "partial" || item.status === "failed") && (
            <>
              <button
                type="button"
                className="text-button"
                disabled={retry.isPending}
                onClick={() => retry.mutate()}
              >
                {retry.isPending ? "解析中…" : "重新解析"}
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => setShowComplete((open) => !open)}
              >
                {showComplete ? "收起" : "手动补全"}
              </button>
            </>
          )}
        </div>
      </div>
      {retry.isError && (
        <p className="mt-2 text-xs text-red-600">{getApiErrorMessage(retry.error)}</p>
      )}
      {notice && <p className="mt-2 text-sm text-text-main" role="status">{notice}</p>}
      {showComplete && (
        <div className="mt-4 border-t border-black/10 pt-4">
          <CompleteForm
            fields={completeFields(item)}
            submitting={complete.isPending}
            error={complete.isError ? getApiErrorMessage(complete.error) : null}
            sourceUrl={item.url}
            initialTitle={item.status === "failed" ? "" : item.title}
            initialSummary={item.summary}
            initialText={item.text_snapshot}
            onSubmit={(body) => complete.mutate(body)}
          />
        </div>
      )}
    </div>
  );
}

export function ImportPage() {
  const [url, setUrl] = useState("");
  const [missingFilter, setMissingFilter] = useState<MissingKind | "all">("all");
  const [queueId, setQueueId] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const highlightIds = new Set(
    (searchParams.get("highlight") ?? "").split(",").map((id) => id.trim()).filter(Boolean),
  );

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["imports"],
    queryFn: () => api.listItems(),
    refetchInterval: (query) =>
      query.state.data?.items.some((item) => item.status === "pending") ? 2000 : false,
  });

  const create = useMutation({
    mutationFn: (source_url: string) => api.createItem({ url: source_url }),
    onSuccess: () => {
      setUrl("");
      qc.invalidateQueries({ queryKey: ["imports"] });
    },
  });

  const focusPaste = () => {
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const items = data?.items ?? [];
  const todayCount = items.filter((item) => item.is_new_today).length;
  const pendingCount = items.filter((item) => item.status === "pending").length;
  const attentionCount = items.filter(
    (item) => item.status === "partial" || item.status === "failed",
  ).length;

  return (
    <main className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
      <header className="blur-nav sticky top-0 z-10">
        <div className="w-full max-w-3xl px-5 py-4 sm:px-8">
          <h2 className="title text-[34px] font-semibold">收件箱</h2>
          <p className="caption mt-1.5">从网页拾起的内容会先落在这里</p>
        </div>
      </header>

      <div className="w-full max-w-3xl px-5 py-6 sm:px-8">
        <div className="grid grid-cols-3 gap-3">
          <GlanceWidget kicker="今日" value={isLoading ? "—" : todayCount} caption="含未完成" />
          <GlanceWidget
            kicker="读取"
            value={isLoading ? "—" : pendingCount}
            caption="正在解析"
            delay={40}
          />
          <GlanceWidget
            kicker="待处理"
            value={isLoading ? "—" : attentionCount}
            caption="需要补全"
            delay={80}
          />
        </div>

        <div className={widgetClass({ size: "lg", className: "widget-enter mt-3" })} style={{ animationDelay: "120ms" }}>
          <p className="widget-kicker">拾起一条</p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <SfIcon className="h-5 w-5 shrink-0 text-text-secondary">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </SfIcon>
              <input
                ref={inputRef}
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="粘贴小红书 / 抖音 / X / 网页链接..."
                className="min-w-0 flex-1 bg-transparent py-2 text-[17px] outline-none placeholder:text-text-secondary"
              />
            </div>
            <button
              type="button"
              disabled={!url.trim() || create.isPending}
              onClick={() => create.mutate(url.trim())}
              className="primary-button shrink-0"
            >
              {create.isPending ? "提交中…" : "解析"}
            </button>
          </div>
        </div>
        {create.isError && (
          <p className="mt-3 px-1 text-sm text-red-600">{getApiErrorMessage(create.error)}</p>
        )}
        {create.isSuccess && (
          <p role="status" className="mt-3 px-1 text-sm text-accent">
            {create.data.duplicate ? "这条已经在书架中。" : create.data.item.status === "pending" ? "已加入解析队列，正在轮询状态。" : "已收下这条内容。"}
            {create.data.duplicate && <Link className="text-button ml-2" to={`/items/${create.data.item.id}`}>打开原条目</Link>}
          </p>
        )}

        {attentionCount > 0 && (
          <div className="widget widget-tint widget-md mt-3 flex items-start gap-2 text-[13px] leading-relaxed text-text-secondary">
            <SfIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent">
              <circle cx="12" cy="12" r="9" />
              <line x1="12" y1="11" x2="12" y2="16" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </SfIcon>
            <span>未完整的内容按缺失原因标出来。可以筛一类，或从第一条开始连续补全。今日新进里也会包含还没读完的。</span>
          </div>
        )}

        <div className="mb-3 mt-7 flex flex-wrap items-center gap-2 px-1">
          <h3 className="text-[13px] font-semibold text-text-secondary">
            最近拾起{isFetching && !isLoading ? " · 刷新中" : ""}
          </h3>
          <button
            type="button"
            className="topic-pill"
            data-active={missingFilter === "all"}
            onClick={() => setMissingFilter("all")}
          >
            全部
          </button>
          {(["media_sequence", "body", "summary", "keyframes", "transcript_blocks"] as MissingKind[])
            .filter((kind) => items.some((item) => item.missing.includes(kind)))
            .map((kind) => (
              <button
                key={kind}
                type="button"
                className="topic-pill"
                data-active={missingFilter === kind}
                onClick={() => setMissingFilter(kind)}
              >
                {missingTaskLabel(kind, items.find((item) => item.missing.includes(kind)) ?? { title: "", media_type: "other" })}
              </button>
            ))}
          {attentionCount > 0 && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                const next = items.find((item) => item.status === "partial" || item.status === "failed");
                setQueueId(next?.id ?? null);
              }}
            >
              连续补全
            </button>
          )}
        </div>
        {isLoading ? (
          <div className="widget widget-md">
            <p className="caption">加载中…</p>
          </div>
        ) : isError ? (
          <div className="widget widget-md">
            <p className="text-sm text-red-600">无法加载导入列表。</p>
            <button type="button" className="text-button mt-2" onClick={() => refetch()}>
              重试
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="widget widget-lg py-8 text-center">
            <p className="caption mb-3">还没有导入内容。粘贴一个链接开始。</p>
            <button type="button" onClick={focusPaste} className="primary-button">
              粘贴链接
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {items
              .filter((item) => missingFilter === "all" || item.missing.includes(missingFilter))
              .map((item, index) => (
                <ImportRow
                  key={item.id}
                  item={item}
                  delay={Math.min(index, 8) * 35}
                  highlighted={highlightIds.has(item.id)}
                  forceOpen={queueId === item.id}
                  onResolved={(updated) => {
                    if (queueId !== item.id) return;
                    if (updated.status !== "ready") return;
                    const next = items.find(
                      (candidate) =>
                        candidate.id !== updated.id &&
                        (candidate.status === "partial" || candidate.status === "failed"),
                    );
                    setQueueId(next?.id ?? null);
                  }}
                />
              ))}
          </div>
        )}
      </div>
    </main>
  );
}
