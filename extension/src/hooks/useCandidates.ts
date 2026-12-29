import { useState, useEffect, useCallback } from "react";
import type { CandidateItem, IngestItemOutcome, IngestStatus } from "@/types/candidate";
import {
  candidateService,
  getCandidates,
  ingestSelected,
  rescanPage,
} from "@/data/candidate-service";
import { sendRuntimeMessage } from "@/shared/runtime";
import type { OpenStudioResponse } from "@/shared/protocol";

function studioPathFor(results: IngestItemOutcome[] | undefined): string {
  const ids = (results ?? []).flatMap((entry) => (entry.itemId ? [entry.itemId] : []));
  if (ids.length === 1) return `/items/${ids[0]}`;
  if (ids.length > 1) {
    return `/import?highlight=${ids.map((id) => encodeURIComponent(id)).join(",")}`;
  }
  return "/import";
}

export function useCandidates(options?: { readOnClickOnly?: boolean }) {
  const readOnClickOnly = options?.readOnClickOnly === true;
  const [activated, setActivated] = useState(!readOnClickOnly);
  const [candidates, setCandidates] = useState<CandidateItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [status, setStatus] = useState<IngestStatus>("idle");
  const [resultMessage, setResultMessage] = useState<string>("");
  const [errorCode, setErrorCode] = useState<string | undefined>();
  const [results, setResults] = useState<IngestItemOutcome[]>([]);
  const [isScanning, setIsScanning] = useState(false);

  // Load initial candidates
  useEffect(() => {
    if (!activated) return;
    let mounted = true;
    setIsScanning(true);

    getCandidates()
      .then((items) => {
        if (mounted) {
          setCandidates(items);
          // A page can contain unrelated recommendations. Start with the most
          // relevant candidate and let people explicitly add the rest.
          setSelectedIds(items.slice(0, 1).map((item) => item.id));
        }
      })
      .finally(() => {
        if (mounted) setIsScanning(false);
      });

    // Subscribe to external updates
    const unsubscribeCandidates = candidateService.onCandidatesUpdated(
      (updatedItems) => {
        if (!mounted) return;
        setCandidates(updatedItems);
        // Keep selected IDs in sync with existing candidates
        setSelectedIds((prev) =>
          prev.filter((id) => updatedItems.some((item) => item.id === id)),
        );
      },
    );

    return () => {
      mounted = false;
      unsubscribeCandidates();
    };
  }, [activated]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  }, []);

  const selectAll = useCallback(() => {
    setSelectedIds(candidates.map((c) => c.id));
  }, [candidates]);

  const clearAll = useCallback(() => {
    setSelectedIds([]);
  }, []);

  const ingest = useCallback(async () => {
    if (selectedIds.length === 0 || status === "loading") return;

    setStatus("loading");
    setErrorCode(undefined);
    setResultMessage("正在入库中...");

    try {
      const result = await ingestSelected(selectedIds);
      if (result.success) {
        setStatus("success");
        setResults(result.results ?? []);
        setResultMessage(result.message || `已成功入库 ${result.ingestedIds.length} 项`);
        setSelectedIds([]);
        setTimeout(() => {
          setStatus("idle");
          setResultMessage("");
        }, 4000);
      } else {
        setStatus("error");
        setErrorCode(result.error);
        setResults(result.results ?? []);
        setResultMessage(result.message || "入库失败，请重试");
      }
    } catch (err) {
      setStatus("error");
      setErrorCode("INGEST_TRANSPORT");
      setResultMessage(
        err instanceof Error ? err.message : "入库异常，请检查网络",
      );
    }
  }, [selectedIds, status]);

  const retry = useCallback(() => {
    ingest();
  }, [ingest]);

  const rescan = useCallback(async () => {
    setIsScanning(true);
    setStatus("idle");
    setResultMessage("");
    try {
      const items = await rescanPage();
      setCandidates(items);
      setSelectedIds(items.slice(0, 1).map((item) => item.id));
    } finally {
      setIsScanning(false);
    }
  }, []);

  const openStudio = useCallback(async () => {
    try {
      const result = await sendRuntimeMessage<OpenStudioResponse>({
        type: "OPEN_STUDIO",
        path: studioPathFor(results),
      });
      if (!result?.ok) throw new Error(result?.error || "暂时无法打开工作室");
    } catch (err) {
      setStatus("error");
      setResultMessage(err instanceof Error ? err.message : "暂时无法打开工作室");
    }
  }, [results]);

  const openSettings = useCallback(async () => {
    try {
      const result = await sendRuntimeMessage<{ ok?: boolean; error?: string }>({ type: "OPEN_POPUP" });
      if (!result?.ok) {
        setResultMessage(result?.error || "请点击工具栏上的拾映图标打开连接设置");
      }
    } catch {
      setResultMessage("请点击工具栏上的拾映图标打开连接设置");
    }
  }, []);

  const ensureActive = useCallback(() => {
    setActivated(true);
  }, []);

  useEffect(() => {
    setActivated(!readOnClickOnly);
  }, [readOnClickOnly]);

  // Hydrated pages and SPA navigation change after document_idle. Re-scan on
  // DOM/URL changes, throttled so infinite feeds cannot keep extraction busy.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastUrl = window.location.href;
    let stopped = false;
    let replaceSelection = false;

    const schedule = (delay = 800, selectNewPage = false) => {
      replaceSelection ||= selectNewPage;
      if (timer || stopped) return;
      timer = setTimeout(() => {
        timer = null;
        if (stopped) return;
        const scan = replaceSelection ? rescan() : rescanPage();
        replaceSelection = false;
        void scan.catch(() => {
          // A transient or hostile DOM must not break the content UI.
        });
      }, delay);
    };

    if (!activated) return;
    const observer = new MutationObserver(() => schedule());
    if (document.body) observer.observe(document.body, { childList: true, subtree: true });
    const routeTimer = window.setInterval(() => {
      if (window.location.href !== lastUrl) {
        lastUrl = window.location.href;
        schedule(250, true);
      }
    }, 1000);

    return () => {
      stopped = true;
      observer.disconnect();
      window.clearInterval(routeTimer);
      if (timer) clearTimeout(timer);
    };
  }, [rescan, activated]);

  return {
    candidates,
    selectedIds,
    status,
    resultMessage,
    errorCode,
    results,
    isScanning,
    isLoading: status === "loading",
    isSuccess: status === "success",
    isError: status === "error",
    toggleSelect,
    selectAll,
    clearAll,
    ingest,
    retry,
    rescan,
    openStudio,
    openSettings,
    ensureActive,
  };
}
