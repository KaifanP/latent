import React from "react";
import type { CandidateItem } from "@/types/candidate";

interface Props {
  candidate: CandidateItem;
  selected: boolean;
  onToggle: (id: string) => void;
}

export const CandidateRow: React.FC<Props> = ({
  candidate,
  selected,
  onToggle,
}) => {
  const openSource = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    window.open(candidate.url, "_blank", "noopener,noreferrer");
  };

  return (
    <div
      className={`latent-candidate-row ${selected ? "selected" : ""}`}
      onClick={() => onToggle(candidate.id)}
      role="checkbox"
      aria-checked={selected}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          onToggle(candidate.id);
        }
      }}
    >
      <div className="latent-checkbox-wrap">
        <div className="latent-checkbox">
          <svg
            className="latent-checkbox-check"
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 6l3 3 5-5" />
          </svg>
        </div>
      </div>

      <div className="latent-thumbnail-wrap">
        {candidate.thumbnail ? (
          <img
            src={candidate.thumbnail}
            alt={candidate.title}
            className="latent-thumbnail-img"
            loading="lazy"
          />
        ) : (
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#6b5a4e"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <polyline points="21 15 16 10 5 21" />
          </svg>
        )}
      </div>

      <div className="latent-row-content">
        <div className="latent-row-title" title={candidate.title}>
          {candidate.title}
        </div>
        <div className="latent-row-meta">
          {candidate.source && (
            <span className="latent-source-chip">{candidate.source}</span>
          )}
          {candidate.author && (
            <span className="latent-row-author">{candidate.author}</span>
          )}
          {candidate.detectedAt && <span>· {candidate.detectedAt}</span>}
        </div>
      </div>
      <button
        type="button"
        className="latent-row-open"
        onClick={openSource}
        aria-label="打开原网页查看"
        title="打开原网页"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 17 17 7M17 7H7M17 7v10" />
        </svg>
      </button>
    </div>
  );
};
