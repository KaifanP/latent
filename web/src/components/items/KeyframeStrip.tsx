import type { Keyframe } from "@latent/contracts";
import { resolveMediaUrl } from "@/lib/media-url";
import { formatTimestampMs } from "@/lib/utils";

export function KeyframeStrip({ keyframes }: { keyframes: Keyframe[] }) {
  if (!keyframes.length) {
    return <p className="caption">暂无关键帧</p>;
  }

  return (
    <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
      {keyframes.map((kf, i) => (
        <div key={i} className="relative shrink-0">
          <img
            src={resolveMediaUrl(kf.url)}
            alt=""
            className="h-32 w-52 rounded-[16px] object-cover"
          />
          <div className="absolute bottom-1 right-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
            {formatTimestampMs(kf.timestamp_ms)}
          </div>
        </div>
      ))}
    </div>
  );
}
