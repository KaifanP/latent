import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api } from "@/api/client";
import { CompleteForm } from "@/components/items/CompleteForm";
import { DeleteItemButton } from "@/components/items/DeleteItemButton";
import { KeyframeStrip } from "@/components/items/KeyframeStrip";
import { MediaGallery } from "@/components/items/MediaGallery";
import { StatusBadge } from "@/components/items/StatusBadge";
import { TopicClassificationCard } from "@/components/items/TopicClassificationCard";
import { SfIcon } from "@/components/icons/SfIcon";
import { getApiErrorMessage } from "@/lib/api-error-message";
import { cleanSummaryText } from "@/lib/clean-summary";
import { completenessLabel } from "@/lib/completeness";
import { completeFields, missingSummary, missingTaskLabel } from "@/lib/missing-tasks";
import { isNearDuplicateText } from "@/lib/text-similarity";
import { LLM_UNAVAILABLE_COPY, useCapabilities } from "@/lib/use-capabilities";
import { isPlayableVideoUrl } from "@/lib/media-url";
import { formatSourceLine, formatTimestampMs, formatTopicName } from "@/lib/utils";
import { useMergeStore } from "@/store/merge-store";

export function ItemDetailPage() {
  const { itemId = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const mergeStore = useMergeStore();
  const [showComplete, setShowComplete] = useState(false);
  const [completeNotice, setCompleteNotice] = useState<string | null>(null);
  const capabilities = useCapabilities();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["item", itemId],
    queryFn: () => api.getItem(itemId),
    enabled: Boolean(itemId),
    refetchInterval: (query) =>
      query.state.data?.status === "pending" ||
      query.state.data?.topic_classification_status === "pending"
        ? 2000
        : false,
  });

  const topicsQuery = useQuery({
    queryKey: ["topic-list"],
    queryFn: () => api.listTopics(),
  });

  const retry = useMutation({
    mutationFn: () => api.retryItem(itemId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["item", itemId] }),
  });

  const complete = useMutation({
    mutationFn: (body: Parameters<typeof api.completeItem>[1]) =>
      api.completeItem(itemId, body),
    onSuccess: (updated) => {
      const notice = missingSummary(updated);
      setCompleteNotice(notice);
      setShowComplete(updated.status !== "ready");
      qc.invalidateQueries({ queryKey: ["item", itemId] });
      qc.invalidateQueries({ queryKey: ["imports"] });
    },
  });

  const [pinMenuOpen, setPinMenuOpen] = useState(false);
  const pinMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (pinMenuRef.current && !pinMenuRef.current.contains(event.target as Node)) {
        setPinMenuOpen(false);
      }
    }
    if (pinMenuOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [pinMenuOpen]);

  const pinMutation = useMutation({
    mutationFn: (topicId?: string) => {
      if (topicId) {
        return api.pinItem(itemId, { topic_id: topicId });
      }
      return api.unpinItem(itemId);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["item", itemId] });
      qc.invalidateQueries({ queryKey: ["topics"] });
    },
  });

  if (isLoading) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <p className="caption">加载中…</p>
      </main>
    );
  }

  if (isError || !data) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-3">
        <p className="text-sm text-text-secondary">无法加载这条内容。</p>
        <button type="button" className="text-button" onClick={() => refetch()}>
          重试
        </button>
      </main>
    );
  }

  const item = data;
  const isVideo =
    item.media_type === "video" ||
    item.keyframes.length > 0 ||
    item.media.some((media) => media.type === "video");
  const hasPlayableFullVideo = item.media.some((media) =>
    isPlayableVideoUrl(
      media.url,
      (media as { mime?: string; mime_type?: string }).mime ||
        (media as { mime?: string; mime_type?: string }).mime_type,
    ),
  );
  const cleanedSummary = cleanSummaryText(item.summary);
  const originalHref = item.link_status === "ok" && item.url ? item.url : undefined;
  const needsAttention = item.status === "partial" || item.status === "failed";
  const topics = topicsQuery.data?.topics ?? [];
  const completeness = completenessLabel(item);
  const completenessText = completeness ? completeness.replace("：", "") : null;
  const captionLine = [formatSourceLine(item.url, item.created_at), completenessText]
    .filter(Boolean)
    .join(" · ");
  const isPinned = Boolean(item.pinned_topic_id);
  const pinnedTopic = topics.find((t) => t.id === item.pinned_topic_id);
  const pinLabel = isPinned ? (pinnedTopic ? formatTopicName(pinnedTopic.name) : "已钉住") : "钉住";

  return (
    <main className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
      <header className="blur-nav sticky top-0 z-10">
        <div className="flex w-full max-w-3xl items-center justify-between px-5 py-3 sm:px-8">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="quiet-button -ml-2"
          aria-label="返回"
        >
          <SfIcon className="h-5 w-5">
            <polyline points="15 18 9 12 15 6" />
          </SfIcon>
          <span className="ml-1">返回</span>
        </button>
        <div className="flex items-center gap-2">
          {needsAttention && <StatusBadge status={item.status} />}
          <div ref={pinMenuRef} className="relative inline-block">
            <button
              type="button"
              disabled={pinMutation.isPending}
              onClick={() => {
                if (topics.length <= 1) {
                  if (isPinned) {
                    pinMutation.mutate(undefined);
                  } else {
                    const tid = item.topic_ids?.[0] || topics[0]?.id;
                    if (tid) pinMutation.mutate(tid);
                  }
                } else {
                  setPinMenuOpen((v) => !v);
                }
              }}
              className="text-button"
              title={isPinned ? "取消钉住" : "钉住到主题"}
              aria-pressed={isPinned}
            >
              <SfIcon filled={isPinned} className="mr-1 h-4 w-4">
                <path d="M16 11.24V7a4 4 0 0 0-8 0v4.24l-1.78.9A2 2 0 0 0 5 13.93V15h6v5l1 1 1-1v-5h6v-1.07a2 2 0 0 0-1.11-1.79l-1.89-.9z" />
              </SfIcon>
              {pinLabel}
              {topics.length > 1 && (
                <SfIcon className="ml-1 h-3 w-3 text-text-secondary">
                  <polyline points="6 9 12 15 18 9" />
                </SfIcon>
              )}
            </button>
            {pinMenuOpen && topics.length > 1 && (
              <div
                role="menu"
                className="absolute right-0 top-full z-30 mt-1.5 w-[240px] rounded-2xl border border-black/10 bg-paper p-1.5 shadow-lg backdrop-blur-md"
              >
                {isPinned && (
                  <button
                    type="button"
                    onClick={() => {
                      pinMutation.mutate(undefined);
                      setPinMenuOpen(false);
                    }}
                    className="flex h-8 min-h-8 w-full items-center justify-between rounded-xl px-3 text-left text-[13px] text-text-secondary hover:bg-black/[0.04] hover:text-text-main"
                  >
                    <span>取消钉住</span>
                  </button>
                )}
                {topics.map((t) => {
                  const active = item.pinned_topic_id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        pinMutation.mutate(t.id);
                        setPinMenuOpen(false);
                      }}
                      className={`flex h-8 min-h-8 w-full items-center justify-between rounded-xl px-3 text-left text-[13px] transition-colors ${
                        active
                          ? "bg-accent/[0.08] font-medium text-accent"
                          : "text-text-main hover:bg-black/[0.04]"
                      }`}
                    >
                      <span className="truncate">{formatTopicName(t.name)}</span>
                      {active && <span className="text-xs">✓</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          {originalHref && (
            <a href={originalHref} target="_blank" rel="noreferrer" className="text-button">
              回原帖
              <SfIcon className="ml-1 h-4 w-4">
                <path d="M7 17 17 7M17 7H7M17 7v10" />
              </SfIcon>
            </a>
          )}
          <DeleteItemButton
            itemId={item.id}
            itemTitle={item.title}
            onDeleted={() => navigate("/import", { replace: true })}
          />
        </div>
        </div>
      </header>

      <div className="w-full max-w-3xl space-y-3 px-5 py-6 sm:px-8">
        <section className="widget widget-lg widget-enter">
          <h1 className="title text-[28px] font-semibold leading-tight sm:text-[34px]">
            {item.status === "failed" ? "未能读取这篇内容" : item.title || item.url || item.id}
          </h1>
          <p className="caption mt-2">{captionLine}</p>
          {item.status === "pending" && (
            <div className="mt-4 flex items-center gap-2 text-sm text-text-secondary">
              <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
              正在读取内容，完成后会自动更新。
            </div>
          )}
        </section>

        {needsAttention && (
          <section className="widget widget-tint widget-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm leading-relaxed text-text-main">
                {item.status === "failed"
                  ? "这条内容没有完整读取。你可以重新读取，或补上已知信息。"
                  : missingSummary(item)}
              </p>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  className="text-button"
                  disabled={retry.isPending}
                  onClick={() => retry.mutate()}
                >
                  {retry.isPending ? "读取中…" : "重新读取"}
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setShowComplete((open) => !open)}
                >
                  {showComplete ? "收起补全" : "手动补全"}
                </button>
              </div>
            </div>
            {retry.isError && <p className="mt-2 text-xs text-text-secondary">{getApiErrorMessage(retry.error)}</p>}
            {item.missing.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {item.missing.map((kind) => (
                  <span key={kind} className="rounded-full bg-white/70 px-2 py-0.5 text-[12px] text-text-secondary">
                    {missingTaskLabel(kind, item)}
                  </span>
                ))}
              </div>
            )}
            {completeNotice && (
              <p className="mt-3 text-sm text-text-main" role="status">{completeNotice}</p>
            )}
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
          </section>
        )}

        {isVideo ? (
          <>
            {isVideo && !hasPlayableFullVideo && (
              <div className="widget widget-tint widget-md flex items-center gap-2 text-[13px] text-text-secondary">
                <SfIcon className="h-4 w-4 shrink-0 text-accent">
                  <circle cx="12" cy="12" r="9" />
                  <line x1="12" y1="16" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12.01" y2="8" />
                </SfIcon>
                当前仅保存摘要与关键帧，未保存完整视频
              </div>
            )}

            {cleanedSummary && (
              <section className="widget widget-lg">
                <h2 className="widget-kicker">视频摘要</h2>
                <p className="reading mt-3 text-text-main">{cleanedSummary}</p>
              </section>
            )}

            <section className="widget widget-lg">
              <h2 className="widget-kicker mb-3">关键画面</h2>
              <KeyframeStrip keyframes={item.keyframes} />
            </section>

            {item.blocks.length > 0 && (
              <section className="widget widget-lg">
                <h2 className="widget-kicker mb-4">字幕记录</h2>
                <div className="space-y-4">
                  {item.blocks.map((block) => (
                    <div key={block.block_id} id={`block-${block.block_id}`} className="flex gap-4 scroll-mt-24">
                      <span className="w-11 shrink-0 pt-0.5 text-xs tabular-nums text-text-secondary">
                        {formatTimestampMs(block.timestamp_ms ?? 0)}
                      </span>
                      <p className="flex-1 text-[15px] leading-relaxed text-text-main">{block.text}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <>
            <section className="widget widget-md overflow-hidden">
              <MediaGallery media={item.media} />
            </section>
            {(cleanedSummary || item.text_snapshot) && (
              <section className="widget widget-lg">
                {cleanedSummary && !isNearDuplicateText(cleanedSummary, item.text_snapshot) && (
                  <p className="reading text-text-main">{cleanedSummary}</p>
                )}
                {item.text_snapshot && (
                  <article className={cleanedSummary && !isNearDuplicateText(cleanedSummary, item.text_snapshot) ? "reading mt-5 whitespace-pre-wrap text-text-main" : "reading whitespace-pre-wrap text-text-main"}>
                    {item.text_snapshot}
                  </article>
                )}
              </section>
            )}
          </>
        )}

        {item.blocks.length > 0 && !isVideo && !isNearDuplicateText(
          item.blocks.map((block) => block.text).join("\n"),
          item.text_snapshot,
        ) && (
          <section className="widget widget-lg space-y-3">
            {item.blocks.map((block) => (
              <p key={block.block_id} id={`block-${block.block_id}`} className="scroll-mt-24 text-[15px] leading-relaxed text-text-main">
                {block.text}
              </p>
            ))}
          </section>
        )}

        <TopicClassificationCard
          item={item}
          topics={topics}
          isTopicsLoading={topicsQuery.isLoading}
          onRetryTopics={() => topicsQuery.refetch()}
        />

        <div className="grid grid-cols-2 gap-3 pt-1">
          <Link to={`/items/${item.id}/chat`} className="widget widget-md widget-interactive flex items-center justify-center gap-2 py-4 text-[15px] font-semibold">
            <SfIcon className="h-4 w-4">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </SfIcon>
            {capabilities.data?.llm === false ? "对话暂不可用" : "围绕这条聊聊"}
          </Link>
          <button
            type="button"
            onClick={() => {
              if (!mergeStore.selectedItemIds.includes(item.id)) {
                mergeStore.toggleItem(item.id);
              }
              navigate("/merge");
            }}
            className="widget widget-accent widget-md widget-interactive flex items-center justify-center gap-2 py-4 text-[15px] font-semibold"
          >
            <SfIcon className="h-4 w-4 text-white">
              <path d="M12 20v-8M12 4v8m0 0H4m8 0h8" />
            </SfIcon>
            加入工作台
          </button>
        </div>
        {capabilities.data?.llm === false && (
          <p className="caption px-1">{LLM_UNAVAILABLE_COPY}</p>
        )}
      </div>
    </main>
  );
}
