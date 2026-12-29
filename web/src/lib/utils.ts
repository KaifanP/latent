import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { inferSourceLabel } from "@/lib/source";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes}分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "昨天";
  if (days < 7) return `${days}天前`;
  return new Date(iso).toLocaleDateString("zh-CN");
}

export function formatTimestampMs(ms?: number): string {
  if (ms == null) return "00:00";
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const platformLabels: Record<string, string> = {
  xiaohongshu: "小红书",
  douyin: "抖音",
  x: "X",
  unknown: "未知来源",
};

export function formatPlatform(platformOrUrl?: string): string {
  if (!platformOrUrl) return "未知来源";
  if (platformLabels[platformOrUrl]) return platformLabels[platformOrUrl];
  if (/^https?:\/\//i.test(platformOrUrl)) return inferSourceLabel(platformOrUrl);
  const fromHost = inferSourceLabel(`https://${platformOrUrl}`);
  return fromHost === "网页" ? platformOrUrl : fromHost;
}

export function formatSourceLine(platformOrUrl?: string, createdAt?: string): string {
  if (!createdAt) return formatPlatform(platformOrUrl);
  const rel = formatRelativeTime(createdAt);
  const today = new Date().toDateString() === new Date(createdAt).toDateString();
  const timeLabel = today ? "今日" : rel;
  return `${formatPlatform(platformOrUrl)} · ${timeLabel}`;
}

export function formatTopicName(name: string): string {
  const localized: Record<string, string> = {
    travel: "旅行",
    food: "美食",
  };
  return localized[name.trim().toLowerCase()] ?? name;
}
