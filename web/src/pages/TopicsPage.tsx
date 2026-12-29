import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { api } from "@/api/client";
import type { Item, ItemStatus, Topic } from "@latent/contracts";
import {
  ITEM_SELECT_SOFT_LIMIT,
  SOFT_LIMIT_USER_MESSAGE,
} from "@latent/contracts";
import { SfIcon } from "@/components/icons/SfIcon";
import { StatusBadge } from "@/components/items/StatusBadge";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TopicDropdown } from "@/components/ui/TopicDropdown";
import { GlanceWidget, widgetClass } from "@/components/ui/Widget";
import { resolveMediaUrl } from "@/lib/media-url";
import { cn, formatSourceLine, formatTopicName } from "@/lib/utils";
import { useMergeStore } from "@/store/merge-store";

type TopicFilter = "all" | "new_today" | "partial" | "failed";

const filterOptions: { value: TopicFilter; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "new_today", label: "今日新进" },
  { value: "partial", label: "待补全" },
  { value: "failed", label: "未读到" },
];

const LONG_PRESS_MS = 480;

function TopicCard({
  item,
  selected,
  selecting,
  delay = 0,
  onToggle,
  onLongPress,
}: {
  item: Item;
  selected: boolean;
  selecting: boolean;
  delay?: number;
  onToggle: () => void;
  onLongPress: () => void;
}) {
  const cover = resolveMediaUrl(item.media?.[0]?.url);
  const title = item.status === "failed" ? "未能读取这篇内容" : item.title || item.url || item.id;
  const cardRef = useRef<HTMLElement>(null);
  const pressTimer = useRef<number | null>(null);
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  function motionOk() {
    return Boolean(cardRef.current) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function stopPickMotion(node: HTMLElement) {
    node.getAnimations().forEach((animation) => {
      if (animation.id === "widget-hold" || animation.id === "widget-pick") animation.cancel();
    });
  }

  function playNow(animation: Animation) {
    const now = document.timeline.currentTime;
    if (animation.startTime == null && typeof now === "number") animation.startTime = now;
  }

  function sink() {
    if (!motionOk()) return;
    const node = cardRef.current!;
    node.style.transition = "none";
    stopPickMotion(node);
    const animation = node.animate(
      [{ transform: "scale(1)" }, { transform: "scale(0.965)" }],
      { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" },
    );
    animation.id = "widget-hold";
    playNow(animation);
  }

  function settleBack() {
    if (!motionOk()) return;
    const node = cardRef.current!;
    node.style.transition = "none";
    const current = getComputedStyle(node).transform;
    stopPickMotion(node);
    const animation = node.animate(
      [{ transform: current === "none" ? "scale(1)" : current }, { transform: "scale(1)" }],
      { duration: 180, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    animation.id = "widget-hold";
    playNow(animation);
    animation.finished.finally(() => {
      node.style.transition = "";
    });
  }

  function pop() {
    if (!motionOk()) return;
    const node = cardRef.current!;
    node.style.transition = "none";
    stopPickMotion(node);
    const animation = node.animate(
      [
        { transform: "scale(0.965) rotate(0deg)" },
        { transform: "scale(1.035) rotate(-1deg)", offset: 0.42 },
        { transform: "scale(1.012) rotate(0.5deg)", offset: 0.72 },
        { transform: "scale(1) rotate(0deg)" },
      ],
      { duration: 440, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    animation.id = "widget-pick";
    playNow(animation);
    animation.finished.finally(() => {
      node.style.transition = "";
    });
  }

  function clearPress(settle: boolean) {
    const pending = pressTimer.current != null;
    if (pressTimer.current != null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
    pressOrigin.current = null;
    if (settle && pending) settleBack();
  }

  useEffect(() => () => clearPress(false), []);

  return (
    <article
      ref={cardRef}
      className={widgetClass({
        photo: true,
        interactive: true,
        className: cn("widget-enter group select-none", selected && "widget-selected", !cover && "bg-white"),
      })}
      style={{ animationDelay: `${delay}ms` }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        suppressClick.current = false;
        pressOrigin.current = { x: event.clientX, y: event.clientY };
        sink();
        pressTimer.current = window.setTimeout(() => {
          pressTimer.current = null;
          suppressClick.current = true;
          onLongPress();
          pop();
        }, LONG_PRESS_MS);
      }}
      onPointerMove={(event) => {
        if (!pressOrigin.current) return;
        const dx = event.clientX - pressOrigin.current.x;
        const dy = event.clientY - pressOrigin.current.y;
        if (dx * dx + dy * dy > 64) clearPress(true);
      }}
      onPointerUp={() => clearPress(true)}
      onPointerCancel={() => clearPress(true)}
      onPointerLeave={() => clearPress(true)}
      onClickCapture={(event) => {
        if (!suppressClick.current) return;
        event.preventDefault();
        event.stopPropagation();
        suppressClick.current = false;
      }}
      onContextMenu={(event) => {
        if (suppressClick.current) event.preventDefault();
      }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggle();
        }}
        className="absolute left-2 top-2 z-10 flex h-9 w-9 items-center justify-center rounded-lg transition-all focus:outline-none"
        aria-pressed={selected}
        aria-label={selected ? "从工作台移除" : "加入工作台"}
      >
        <span
          className={cn(
            "custom-check flex h-[17px] w-[17px] items-center justify-center rounded-[5px] text-[10px] font-bold transition-all",
            selected
              ? "border-accent bg-accent text-white opacity-100"
              : cn(
                  "border-[0.5px] border-black/15 bg-white/80 text-transparent hover:border-accent/35 hover:bg-white hover:opacity-100 group-hover:opacity-80",
                  selecting ? "opacity-90" : "opacity-40",
                ),
          )}
          data-checked={selected}
        >
          {selected ? "✓" : ""}
        </span>
      </button>
      <Link to={`/items/${item.id}`} className="absolute inset-0 z-[1]" aria-label={title} />
      {cover ? (
        <img
          src={cover}
          alt=""
          className={cn("absolute inset-0 h-full w-full object-cover transition-[filter]", selected && "brightness-[0.92]")}
        />
      ) : (
        <div className="absolute inset-0 bg-[linear-gradient(165deg,#fbf6ef_0%,#f3e4d4_100%)]" />
      )}
      {item.status !== "ready" && (
        <div className="pointer-events-none absolute right-3 top-3 z-[2]">
          <StatusBadge status={item.status} />
        </div>
      )}
      {item.media_type === "video" && item.status === "ready" && (
        <div className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/85 text-accent shadow-sm backdrop-blur-md">
            <SfIcon filled className="ml-0.5 h-4 w-4">
              <polygon points="5 3 19 12 5 21 5 3" />
            </SfIcon>
          </div>
        </div>
      )}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 z-[2] p-4 pt-16",
          cover && "bg-gradient-to-t from-black/75 via-black/25 to-transparent text-white",
        )}
      >
        <h3 className={cn("title line-clamp-2 text-[17px] font-semibold leading-snug", !cover && "text-text-main")}>
          {item.is_new_today ? (
            <span className={cover ? "pill-new" : "mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-accent align-middle"} aria-label="新进" />
          ) : null}
          {title}
        </h3>
        <div className={cn("mt-2 text-[12px]", cover ? "text-white/75" : "text-text-secondary-strong")}>
          {formatSourceLine(item.url, item.created_at)}
        </div>
      </div>
    </article>
  );
}

export function TopicsPage() {
  const [filter, setFilter] = useState<TopicFilter>("all");
  const [topicId, setTopicId] = useState<string>("all");
  const [selectingMode, setSelectingMode] = useState(false);
  const navigate = useNavigate();
  const mergeStore = useMergeStore();

  const topicsQuery = useQuery({
    queryKey: ["topic-list"],
    queryFn: () => api.listTopics(),
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["topics", filter, topicId],
    queryFn: () =>
      api.listItems({
        status: (filter === "partial" || filter === "failed" ? filter : undefined) as
          | ItemStatus
          | undefined,
        new_today: filter === "new_today",
        topic_id: topicId === "all" ? undefined : topicId,
      }),
  });

  const allItemsQuery = useQuery({
    queryKey: ["topics", "all-ids"],
    queryFn: () => api.listItems(),
  });

  useEffect(() => {
    if (allItemsQuery.data?.items) {
      mergeStore.pruneMissing(allItemsQuery.data.items.map((item) => item.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allItemsQuery.data?.items]);

  const topics: Topic[] = topicsQuery.data?.topics ?? [];
  const selectedCount = mergeStore.selectedItemIds.length;
  const overLimit = selectedCount > ITEM_SELECT_SOFT_LIMIT;
  const isGloballyEmpty =
    !allItemsQuery.isLoading && (allItemsQuery.data?.items ?? []).length === 0;
  const shelfItems = (data?.items ?? []).filter((item) =>
    filter === "all" ? item.status === "ready" : true,
  );
  const readyCount = (allItemsQuery.data?.items ?? []).filter((item) => item.status === "ready").length;
  const todayCount = (allItemsQuery.data?.items ?? []).filter((item) => item.is_new_today).length;

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <header className="blur-nav sticky top-0 z-10">
        <div className="w-full max-w-6xl px-5 py-4 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="title text-[34px] font-semibold">书架</h2>
              <p className="caption mt-1.5">已经可以阅读的内容，留在这里慢慢看</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="text-button"
                aria-pressed={selectingMode}
                onClick={() => setSelectingMode((open) => !open)}
              >
                {selectingMode ? "完成" : "选择"}
              </button>
              <SegmentedControl value={filter} options={filterOptions} onChange={setFilter} />
              <TopicDropdown value={topicId} topics={topics} onChange={setTopicId} />
            </div>
          </div>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            className="topic-pill shrink-0 text-[13px]"
            data-active={topicId === "all"}
            onClick={() => setTopicId("all")}
          >
            全部主题
          </button>
          {topics.map((topic) => (
            <button
              key={topic.id}
              type="button"
              className="topic-pill shrink-0 text-[13px]"
              data-active={topicId === topic.id}
              onClick={() => setTopicId(topic.id)}
            >
              {formatTopicName(topic.name)}
            </button>
          ))}
        </div>
        </div>
      </header>

      <div className="w-full max-w-6xl px-5 py-6 pb-28 sm:px-8">
        <div className="mb-3 grid grid-cols-3 gap-3">
          <GlanceWidget kicker="在架" value={allItemsQuery.isLoading ? "—" : readyCount} caption="只计已可读" />
          <GlanceWidget kicker="今日" value={allItemsQuery.isLoading ? "—" : todayCount} caption="新进书架" delay={40} />
          <GlanceWidget kicker="工作台" value={selectedCount} caption="已放进去" delay={80} />
        </div>
        <p className="mb-4 px-1 text-[13px] text-text-secondary">
          点「选择」放入工作台，也可以长按。书架这里只显示已经可以阅读的内容，还不完整的留在收件箱。
        </p>
        {topicsQuery.isError && (
          <div className="mb-5 flex items-center gap-2 text-sm text-text-secondary">
            <SfIcon className="h-4 w-4 text-accent">
              <circle cx="12" cy="12" r="9" />
              <line x1="12" y1="11" x2="12" y2="16" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </SfIcon>
            <span>主题暂时未加载完整。</span>
            <button type="button" className="text-button" onClick={() => topicsQuery.refetch()}>
              重试
            </button>
          </div>
        )}
        {isLoading ? (
          <p className="caption px-2">加载中…</p>
        ) : isError ? (
          <div>
            <p className="text-sm text-text-secondary">暂时无法打开书架。</p>
            <button type="button" className="text-button mt-2" onClick={() => refetch()}>
              重试
            </button>
          </div>
        ) : shelfItems.length === 0 ? (
          isGloballyEmpty ? (
            <div className="px-2 py-8 text-center">
              <p className="caption mb-3">还没有导入任何内容。</p>
              <Link to="/import" className="primary-button">
                去收件箱拾起内容
              </Link>
            </div>
          ) : filter === "all" ? (
            <div className="px-2 py-8 text-center">
              <p className="caption mb-3">收件箱里的内容正在读取，完成后会出现在书架。</p>
              <Link to="/import" className="text-button">
                回到收件箱
              </Link>
            </div>
          ) : (
            <p className="caption px-2">这个筛选下还没有内容。</p>
          )
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shelfItems.map((item, index) => (
              <TopicCard
                key={item.id}
                item={item}
                delay={Math.min(index, 8) * 40}
                selected={mergeStore.selectedItemIds.includes(item.id)}
                selecting={selectingMode || selectedCount > 0}
                onToggle={() => {
                  setSelectingMode(true);
                  mergeStore.toggleItem(item.id);
                }}
                onLongPress={() => {
                  if (!mergeStore.selectedItemIds.includes(item.id)) mergeStore.toggleItem(item.id);
                }}
              />
            ))}
          </div>
        )}
      </div>

      {selectedCount > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[108px] z-30 flex justify-center px-4 md:bottom-6">
          <div className="material-dock pointer-events-auto flex max-w-xl flex-wrap items-center gap-3 px-3 py-2.5">
            <div className="min-w-[140px] px-2">
              <p className="text-sm font-semibold text-text-main">已放入工作台 {selectedCount} 条</p>
              <p className="text-xs text-text-secondary">建议最多 {ITEM_SELECT_SOFT_LIMIT} 条</p>
              {selectedCount < 2 && <p className="caption mt-0.5">再选一条，就能开始整理。</p>}
              {overLimit && (
                <div className="mt-1 inline-flex items-center gap-1.5 text-[13px] text-text-secondary">
                  <SfIcon className="h-4 w-4 text-accent">
                    <circle cx="12" cy="12" r="9" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </SfIcon>
                  {SOFT_LIMIT_USER_MESSAGE}
                </div>
              )}
            </div>
            <div className="ml-auto flex gap-1">
              <button
                type="button"
                className="inline-flex min-h-8 items-center justify-center rounded-full px-2.5 text-sm font-medium text-text-main transition-colors hover:bg-black/[0.05]"
                onClick={() => mergeStore.clearSelection()}
              >
                清空
              </button>
              <button
                type="button"
                onClick={() => navigate("/merge")}
                className="primary-button"
              >
                {selectedCount < 2 ? "查看工作台" : "前往工作台"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
