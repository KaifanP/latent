import React, { useState, useRef, useEffect, useCallback } from "react";
import { useCandidates } from "@/hooks/useCandidates";
import { CandidatePanel } from "./CandidatePanel";
import { SfIcon } from "@/components/SfIcon";
import { normalizeSettings, SETTINGS_KEYS, siteOrigin } from "@/shared/settings";
import { sendRuntimeMessage } from "@/shared/runtime";
import type { GetSettingsResponse } from "@/shared/protocol";

const BALL_SIZE = 46;
const EDGE_PADDING = 8;
const STORAGE_KEY = "latent_floating_ball_pos_v1";

interface Position {
  x: number;
  y: number;
  side: "left" | "right";
}

function getInitialPosition(): Position {
  if (typeof window === "undefined") {
    return { x: 500, y: 200, side: "right" };
  }

  const winW = window.innerWidth;
  const winH = window.innerHeight;

  // Default: parked on right edge, roughly 40% from top
  return {
    x: Math.max(EDGE_PADDING, winW - BALL_SIZE - EDGE_PADDING),
    y: Math.max(40, Math.min(winH * 0.4, winH - BALL_SIZE - 40)),
    side: "right",
  };
}

function validStoredPosition(value: unknown): Position | null {
  if (!value || typeof value !== "object") return null;
  const parsed = value as Partial<Position>;
  if (
    typeof parsed.x !== "number" ||
    typeof parsed.y !== "number" ||
    (parsed.side !== "left" && parsed.side !== "right")
  ) {
    return null;
  }
  const winW = window.innerWidth;
  const winH = window.innerHeight;
  return {
    x: parsed.side === "left" ? EDGE_PADDING : Math.max(EDGE_PADDING, winW - BALL_SIZE - EDGE_PADDING),
    y: Math.max(16, Math.min(parsed.y, winH - BALL_SIZE - 16)),
    side: parsed.side,
  };
}

async function persistPosition(position: Position) {
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    await chrome.storage.local.set({ [STORAGE_KEY]: position });
  }
}

export const FloatingBall: React.FC = () => {
  const [pos, setPos] = useState<Position>(getInitialPosition);
  const [isDragging, setIsDragging] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [settingsReady, setSettingsReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [readOnClickOnly, setReadOnClickOnly] = useState(true);

  const {
    candidates,
    selectedIds,
    status,
    resultMessage,
    errorCode,
    results,
    isScanning,
    toggleSelect,
    selectAll,
    clearAll,
    ingest,
    retry,
    rescan,
    openStudio,
    openSettings,
    ensureActive,
  } = useCandidates({ readOnClickOnly: !settingsReady || readOnClickOnly || paused });

  useEffect(() => {
    let mounted = true;
    const apply = async () => {
      let settings = normalizeSettings(null);
      try {
        const viaBg = await sendRuntimeMessage<GetSettingsResponse>({ type: "GET_SETTINGS" });
        settings = normalizeSettings(viaBg);
      } catch {
        if (typeof chrome !== "undefined" && chrome.storage?.local) {
          const stored = await chrome.storage.local.get(Object.values(SETTINGS_KEYS));
          settings = normalizeSettings(stored);
        }
      }
      if (!mounted) return;
      const host = window.location.host;
      setReadOnClickOnly(settings.readOnClickOnly === true);
      const approved = (settings.pageOrigins ?? []).includes(siteOrigin(window.location.href) ?? "");
      setPaused(!approved || settings.globallyPaused === true || (settings.pausedHosts ?? []).includes(host));
      setSettingsReady(true);
    };
    void apply();
    const onChanged = () => {
      void apply();
    };
    if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(onChanged);
    }
    return () => {
      mounted = false;
      if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
        chrome.storage.onChanged.removeListener(onChanged);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.storage?.local) return;
    void chrome.storage.local.get(STORAGE_KEY).then((stored) => {
      const nextPosition = validStoredPosition(stored[STORAGE_KEY]);
      if (nextPosition) setPos(nextPosition);
    }).catch(() => {
      // Keeping the default position is a safe fallback.
    });
  }, []);

  const dragStartRef = useRef<{
    startX: number;
    startY: number;
    initialX: number;
    initialY: number;
    hasMoved: boolean;
  }>({
    startX: 0,
    startY: 0,
    initialX: 0,
    initialY: 0,
    hasMoved: false,
  });

  const ballRef = useRef<HTMLButtonElement>(null);

  const closePanel = useCallback(() => {
    setIsPanelOpen(false);
    window.setTimeout(() => ballRef.current?.focus(), 0);
  }, []);

  // Keep within bounds on window resize
  useEffect(() => {
    const handleResize = () => {
      setPos((prev) => {
        const winW = window.innerWidth;
        const winH = window.innerHeight;
        const x =
          prev.side === "left"
            ? EDGE_PADDING
            : Math.max(EDGE_PADDING, winW - BALL_SIZE - EDGE_PADDING);
        const y = Math.max(16, Math.min(prev.y, winH - BALL_SIZE - 16));
        return { x, y, side: prev.side };
      });
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Pointer event handlers for dragging
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      // Only primary mouse button or touch
      if (e.button !== 0) return;

      const target = e.currentTarget;
      target.setPointerCapture(e.pointerId);

      dragStartRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        initialX: pos.x,
        initialY: pos.y,
        hasMoved: false,
      };

      setIsDragging(true);
    },
    [pos],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!isDragging) return;

      const dx = e.clientX - dragStartRef.current.startX;
      const dy = e.clientY - dragStartRef.current.startY;

      if (Math.hypot(dx, dy) > 4) {
        dragStartRef.current.hasMoved = true;
      }

      const winW = window.innerWidth;
      const winH = window.innerHeight;

      const newX = Math.max(
        0,
        Math.min(dragStartRef.current.initialX + dx, winW - BALL_SIZE),
      );
      const newY = Math.max(
        10,
        Math.min(dragStartRef.current.initialY + dy, winH - BALL_SIZE - 10),
      );

      setPos({
        x: newX,
        y: newY,
        side: newX + BALL_SIZE / 2 < winW / 2 ? "left" : "right",
      });
    },
    [isDragging],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!isDragging) return;

      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture already lost
      }

      setIsDragging(false);

      if (!dragStartRef.current.hasMoved) {
        ensureActive();
        setIsPanelOpen((prev) => !prev);
        return;
      }

      // Drag ended: Snap to left or right edge
      const winW = window.innerWidth;
      const winH = window.innerHeight;
      const isLeft = pos.x + BALL_SIZE / 2 < winW / 2;
      const targetSide: "left" | "right" = isLeft ? "left" : "right";
      const snapX = isLeft
        ? EDGE_PADDING
        : Math.max(EDGE_PADDING, winW - BALL_SIZE - EDGE_PADDING);
      const snapY = Math.max(16, Math.min(pos.y, winH - BALL_SIZE - 16));

      const finalPos: Position = { x: snapX, y: snapY, side: targetSide };
      setPos(finalPos);

      void persistPosition(finalPos).catch(() => {
        // Position memory is a convenience; the ball still works without it.
      });
    },
    [isDragging, pos, ensureActive],
  );

  // Compute panel anchor coordinates so it neatly aligns near the ball
  const computePanelPosition = () => {
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const PANEL_WIDTH = 370;
    const PANEL_APPROX_HEIGHT = 480;

    const top = Math.max(
      16,
      Math.min(pos.y - 30, winH - PANEL_APPROX_HEIGHT - 16),
    );

    if (pos.side === "right") {
      const right = Math.min(
        winW - PANEL_WIDTH - 16,
        Math.max(16, winW - pos.x + 12),
      );
      return { top, right };
    } else {
      const left = Math.min(
        winW - PANEL_WIDTH - 16,
        Math.max(16, pos.x + BALL_SIZE + 12),
      );
      return { top, left };
    }
  };

  const isParked = !isDragging && !isHovered && !isPanelOpen;
  const wrapperClasses = [
    "latent-ball-wrapper",
    isDragging ? "dragging" : "",
    isParked && pos.side === "right" ? "parked-right" : "",
    isParked && pos.side === "left" ? "parked-left" : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (paused) return null;

  return (
    <>
      <div
        className={wrapperClasses}
        style={{
          transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        }}
      >
        <button
          type="button"
          ref={ballRef}
          className="latent-ball"
          aria-label="拾映，查看可收集的内容"
          aria-expanded={isPanelOpen}
          aria-controls="latent-candidate-panel"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          {/* Brand Aperture / Shutter Icon */}
          <div className="latent-ball-glyph">
            <SfIcon className="w-5 h-5">
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="3.5" />
              <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
            </SfIcon>
          </div>

          {/* Candidate Count Badge (shown when not collapsed or when items detected) */}
          {candidates.length > 0 && !isPanelOpen && (
            <span className="latent-ball-badge">{candidates.length}</span>
          )}
        </button>
      </div>

      {/* Expanded Candidate Panel */}
      <CandidatePanel
        isOpen={isPanelOpen}
        onClose={closePanel}
        candidates={candidates}
        selectedIds={selectedIds}
        status={status}
        resultMessage={resultMessage}
        errorCode={errorCode}
        results={results}
        isScanning={isScanning}
        onToggleSelect={toggleSelect}
        onSelectAll={selectAll}
        onClearAll={clearAll}
        onIngest={ingest}
        onRetry={retry}
        onRescan={rescan}
        onOpenStudio={openStudio}
        onOpenSettings={openSettings}
        panelPosition={computePanelPosition()}
      />
    </>
  );
};
