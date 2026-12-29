import React, { useEffect, useRef } from "react";
import type { CandidateItem, IngestItemOutcome, IngestStatus } from "@/types/candidate";
import { CandidateRow } from "./CandidateRow";
import { SfIcon } from "@/components/SfIcon";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  candidates: CandidateItem[];
  selectedIds: string[];
  status: IngestStatus;
  resultMessage: string;
  errorCode?: string;
  results?: IngestItemOutcome[];
  isScanning: boolean;
  onToggleSelect: (id: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  onIngest: () => void;
  onRetry: () => void;
  onRescan: () => void;
  onOpenStudio: () => Promise<void>;
  onOpenSettings: () => Promise<void>;
  panelPosition: { top: number; left?: number; right?: number };
}

export const CandidatePanel: React.FC<Props> = ({
  isOpen,
  onClose,
  candidates,
  selectedIds,
  status,
  resultMessage,
  errorCode,
  results = [],
  isScanning,
  onToggleSelect,
  onSelectAll,
  onClearAll,
  onIngest,
  onRetry,
  onRescan,
  onOpenStudio,
  onOpenSettings,
  panelPosition,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    closeRef.current?.focus();
    const root = panelRef.current;
    if (!root) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...root.querySelectorAll<HTMLElement>(
        'button, a, input, textarea, select, [tabindex]:not([tabindex="-1"])',
      )].filter((node) => !node.hasAttribute("disabled"));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = (root.getRootNode() as Document | ShadowRoot).activeElement;
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    root.addEventListener("keydown", onKey);
    return () => root.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const allSelected =
    candidates.length > 0 && selectedIds.length === candidates.length;
  const noneSelected = selectedIds.length === 0;
  const isLoading = status === "loading";
  const isSuccess = status === "success";
  const isError = status === "error";

  // Prevent click propagation to overlay
  const handlePanelClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  return (
    <>
      {/* Dimmed backdrop overlay */}
      <div className="latent-panel-overlay" onClick={onClose} />

      {/* Main floating card panel */}
      <div
        id="latent-candidate-panel"
        ref={panelRef}
        className="latent-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="latent-panel-title"
        style={{
          top: `${panelPosition.top}px`,
          ...(panelPosition.right !== undefined
            ? { right: `${panelPosition.right}px` }
            : {}),
          ...(panelPosition.left !== undefined
            ? { left: `${panelPosition.left}px` }
            : {}),
        }}
        onClick={handlePanelClick}
      >
        {/* Header */}
        <div className="latent-panel-header">
          <div className="latent-header-title-group">
            <div className="latent-header-logo">
              <SfIcon className="w-5 h-5">
                <circle cx="12" cy="12" r="9" />
                <circle cx="12" cy="12" r="3.5" />
                <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
              </SfIcon>
            </div>
            <span id="latent-panel-title" className="latent-header-title">拾映</span>
            <span className="latent-header-badge">
              {isSuccess ? "已收入" : isScanning ? "扫描中" : `发现 ${candidates.length} 项`}
            </span>
          </div>

          <button
            type="button"
            ref={closeRef}
            className="latent-close-btn"
            onClick={onClose}
            aria-label="关闭面板"
          >
            <SfIcon className="w-3.5 h-3.5">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </SfIcon>
          </button>
        </div>

        {/* Toolbar: Selection counts & Select All / Clear */}
        <div className="latent-panel-toolbar">
          <span className="latent-toolbar-count">
            已选 {selectedIds.length} / {candidates.length} 项
          </span>

          <div className="latent-toolbar-actions">
            <button
              type="button"
              className="latent-toolbar-link"
              onClick={allSelected ? onClearAll : onSelectAll}
              disabled={isLoading || candidates.length === 0}
            >
              {allSelected ? "清空" : "全选"}
            </button>
            {candidates.length > 0 && !allSelected && !noneSelected && (
              <button
                type="button"
                className="latent-toolbar-link"
                onClick={onClearAll}
                disabled={isLoading}
              >
                清空
              </button>
            )}
          </div>
        </div>

        {/* Candidate List or Empty State */}
        <div className="latent-candidate-list">
          {isSuccess ? (
            <div className="latent-empty-state">
              <div className="latent-empty-text">{resultMessage || "已收入书架"}</div>
              {results.length > 0 && (
                <div className="latent-empty-text">
                  {results.map((entry) => (
                    <div key={entry.candidateId}>
                      {entry.outcome === "duplicate"
                        ? "已在书架中"
                        : entry.outcome === "failed"
                          ? entry.message || "失败"
                          : "已收入"}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : candidates.length > 0 ? (
            candidates.map((cand) => (
              <CandidateRow
                key={cand.id}
                candidate={cand}
                selected={selectedIds.includes(cand.id)}
                onToggle={onToggleSelect}
              />
            ))
          ) : (
            <div className="latent-empty-state">
              <SfIcon className="latent-empty-icon">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </SfIcon>
              <div className="latent-empty-text">当前页面未发现候选灵感</div>
              <button
                type="button"
                className="latent-rescan-btn"
                onClick={onRescan}
                disabled={isScanning}
              >
                {isScanning ? "正在扫描..." : "重新扫描页面"}
              </button>
            </div>
          )}
        </div>

        {/* Footer & Actions */}
        <div className="latent-panel-footer">
          {/* Result Feedback Banner */}
          {isSuccess && (
            <div className="latent-feedback-banner success">
              <div className="latent-feedback-left">
                <SfIcon className="w-4 h-4">
                  <path d="M20 6L9 17l-5-5" />
                </SfIcon>
                <span>{resultMessage || "入库成功"}</span>
              </div>
              <button type="button" className="latent-open-studio-btn" onClick={() => void onOpenStudio()}>
                在拾映中查看
              </button>
            </div>
          )}

          {isError && (
            <div className="latent-feedback-banner error">
              <div className="latent-feedback-left">
                <SfIcon className="w-4 h-4">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </SfIcon>
                <span>{resultMessage || "入库失败"}</span>
              </div>
              <button
                type="button"
                className="latent-retry-btn"
                onClick={onRetry}
              >
                重试
              </button>
              {(errorCode === "MISSING_API_BASE" || errorCode === "INVITE_REQUIRED") && (
                <button type="button" className="latent-open-studio-btn" onClick={() => void onOpenSettings()}>
                  打开连接设置
                </button>
              )}
            </div>
          )}

          {/* Primary CTA */}
          <button
            type="button"
            className="latent-primary-btn"
            onClick={onIngest}
            disabled={isLoading || noneSelected || isSuccess}
          >
            {isLoading ? (
              <>
                <div className="latent-spinner" />
                <span>正在入库中...</span>
              </>
            ) : isSuccess ? (
              <>
                <SfIcon className="w-4 h-4">
                  <path d="M20 6L9 17l-5-5" />
                </SfIcon>
                <span>入库完成</span>
              </>
            ) : (
              <span>
                确认入库
                {selectedIds.length > 0 ? ` (${selectedIds.length})` : ""}
              </span>
            )}
          </button>
        </div>
      </div>
    </>
  );
};
