import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";

export function useCapabilities() {
  return useQuery({
    queryKey: ["capabilities"],
    queryFn: () => api.getCapabilities(),
    staleTime: 30_000,
  });
}

export const LLM_UNAVAILABLE_COPY =
  "服务端还没有配置模型。对话和继续修改暂时不可用，整理初稿仍然可以生成。";
