import { useEffect, useRef, useState } from "react";
import type { MediaItem } from "@latent/contracts";
import { SfIcon } from "@/components/icons/SfIcon";
import { resolveMediaUrl } from "@/lib/media-url";

function MediaTile({
  item,
  index,
  total,
}: {
  item: MediaItem;
  index: number;
  total: number;
}) {
  const resolvedUrl = resolveMediaUrl(item.url);
  const [status, setStatus] = useState<"loading" | "loaded" | "error">(() => {
    return resolvedUrl ? "loading" : "error";
  });

  return (
    <div className="relative h-72 w-[min(78vw,24rem)] shrink-0 overflow-hidden rounded-[18px] bg-paper-sidebar">
      {resolvedUrl && status !== "error" ? (
        <img
          src={resolvedUrl}
          alt={`媒体 ${index + 1}，共 ${total} 张`}
          className={`h-full w-full object-cover transition-opacity duration-200 ${
            status === "loaded" ? "opacity-100" : "opacity-0"
          }`}
          onLoad={() => setStatus("loaded")}
          onError={() => setStatus("error")}
        />
      ) : null}

      {status === "loading" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-paper/90 text-text-secondary">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-black/10 border-t-accent" />
          <span className="text-xs font-medium">加载中</span>
        </div>
      )}

      {status === "error" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-paper text-text-secondary">
          <SfIcon className="h-6 w-6">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <polyline points="21 15 16 10 5 21" />
          </SfIcon>
          <span className="text-xs font-medium">媒体暂时不可用</span>
        </div>
      )}

      {status === "loaded" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 via-black/25 to-transparent px-3 pb-2 pt-6 text-xs text-white">
          <span className="font-medium text-white/95">
            图片 {index + 1}/{total}
          </span>
        </div>
      )}
    </div>
  );
}

export function MediaGallery({ media = [] }: { media?: MediaItem[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const node = scroller.current?.children[index] as HTMLElement | undefined;
    node?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  }, [index]);

  if (media.length === 0) {
    return (
      <div className="flex h-48 w-full flex-col items-center justify-center rounded-[18px] bg-paper-sidebar text-text-secondary">
        <SfIcon className="mb-2 h-6 w-6">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <polyline points="21 15 16 10 5 21" />
        </SfIcon>
        <span className="text-xs font-medium">暂无媒体</span>
      </div>
    );
  }

  const move = (next: number) => {
    setIndex(Math.max(0, Math.min(media.length - 1, next)));
  };

  return (
    <div
      className="relative"
      tabIndex={0}
      role="group"
      aria-label={`图片 ${index + 1}，共 ${media.length} 张`}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") {
          event.preventDefault();
          move(index + 1);
        }
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          move(index - 1);
        }
      }}
    >
      <div ref={scroller} className="media-scroll-snap">
        {media.map((item, itemIndex) => (
          <MediaTile
            key={item.content_hash || `${item.index}-${itemIndex}`}
            item={item}
            index={itemIndex}
            total={media.length}
          />
        ))}
      </div>
      {media.length > 1 && (
        <>
          <button
            type="button"
            className="absolute left-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-text-main shadow disabled:opacity-30"
            aria-label="上一张"
            disabled={index === 0}
            onClick={() => move(index - 1)}
          >
            <SfIcon className="h-4 w-4">
              <polyline points="15 18 9 12 15 6" />
            </SfIcon>
          </button>
          <button
            type="button"
            className="absolute right-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-text-main shadow disabled:opacity-30"
            aria-label="下一张"
            disabled={index === media.length - 1}
            onClick={() => move(index + 1)}
          >
            <SfIcon className="h-4 w-4">
              <polyline points="9 18 15 12 9 6" />
            </SfIcon>
          </button>
          <div className="mt-3 flex items-center justify-center gap-1.5">
            {media.map((item, itemIndex) => (
              <button
                key={item.content_hash || `${item.index}-${itemIndex}`}
                type="button"
                aria-label={`第 ${itemIndex + 1} 张`}
                aria-current={itemIndex === index ? "true" : undefined}
                className={`h-1.5 rounded-full ${itemIndex === index ? "w-4 bg-accent" : "w-1.5 bg-black/20"}`}
                onClick={() => move(itemIndex)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
