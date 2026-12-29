import { useState } from "react";
import type { CompleteItemRequest } from "@latent/contracts";

export interface CompleteFields {
  title: boolean;
  summary: boolean;
  body: boolean;
  media: boolean;
}

interface Props {
  fields: CompleteFields;
  submitting?: boolean;
  error?: string | null;
  sourceUrl?: string;
  initialTitle?: string;
  initialSummary?: string;
  initialText?: string;
  onSubmit: (body: CompleteItemRequest) => void;
}

export function CompleteForm({
  fields,
  submitting,
  error,
  sourceUrl,
  initialTitle = "",
  initialSummary = "",
  initialText = "",
  onSubmit,
}: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [summary, setSummary] = useState(initialSummary);
  const [text, setText] = useState(initialText);
  const [mediaUrl, setMediaUrl] = useState("");
  const [clientError, setClientError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (fields.title && !title.trim()) {
      setClientError("请填写标题");
      return;
    }
    if (fields.summary && !summary.trim()) {
      setClientError("请填写摘要");
      return;
    }
    if (fields.body && !text.trim()) {
      setClientError("请填写正文");
      return;
    }
    if (fields.media && !mediaUrl.trim()) {
      setClientError("请填写图片地址");
      return;
    }
    setClientError(null);
    const body: CompleteItemRequest = {};
    if (fields.title && title.trim()) body.title = title.trim();
    if (fields.summary && summary.trim()) body.summary = summary.trim();
    if (fields.body && text.trim()) body.text_snapshot = text.trim();
    if (fields.media && mediaUrl.trim()) {
      body.media = [{ url: mediaUrl.trim(), index: 0, type: "image" }];
    }
    onSubmit(body);
  };

  return (
    <form className="space-y-4 bg-transparent pt-1" onSubmit={handleSubmit}>
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <h4 className="text-[15px] font-medium text-text-main">手动补全</h4>
          <span className="text-xs text-text-secondary">带 * 为必填</span>
        </div>
        <p className="field-help text-[13px] leading-relaxed">
          只需要补上现在还缺的内容。保存后会告诉你是已补全，还是仍缺什么。
        </p>
        {sourceUrl && (
          <p className="field-help truncate text-[12px]" title={sourceUrl}>
            来源链接：{sourceUrl}
          </p>
        )}
      </div>

      {fields.title && (
        <div className="space-y-1.5">
          <label htmlFor="complete-title" className="field-label flex items-center gap-1">
            <span>标题</span>
            <span className="text-red-500" aria-label="必填">*</span>
          </label>
          <input
            id="complete-title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (clientError && e.target.value.trim()) setClientError(null);
            }}
            placeholder="输入内容标题..."
            className="field-input"
          />
        </div>
      )}

      {fields.summary && (
        <div className="space-y-1.5">
          <label htmlFor="complete-summary" className="field-label flex items-center gap-1">
            <span>摘要</span>
            <span className="text-red-500" aria-label="必填">*</span>
          </label>
          <input
            id="complete-summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="简述核心要点..."
            className="field-input"
          />
        </div>
      )}

      {fields.body && (
        <div className="space-y-1.5">
          <label htmlFor="complete-text" className="field-label flex items-center gap-1">
            <span>正文</span>
            <span className="text-red-500" aria-label="必填">*</span>
          </label>
          <textarea
            id="complete-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="正文或文本快照..."
            rows={4}
            className="field-textarea"
          />
        </div>
      )}

      {fields.media && (
        <div className="space-y-1.5">
          <label htmlFor="complete-media" className="field-label flex items-center gap-1">
            <span>图片地址</span>
            <span className="text-red-500" aria-label="必填">*</span>
          </label>
          <input
            id="complete-media"
            value={mediaUrl}
            onChange={(e) => setMediaUrl(e.target.value)}
            placeholder="https://..."
            className="field-input"
          />
        </div>
      )}

      {!fields.title && !fields.summary && !fields.body && !fields.media && (
        <p className="text-[13px] leading-relaxed text-text-secondary">
          还缺的部分没法在这里手填。可以重新读取，或打开原帖核对。
        </p>
      )}
      {clientError && <p className="text-xs text-red-600">{clientError}</p>}

      <div className="flex items-center justify-between pt-1">
        {error ? (
          <p className="text-xs text-red-600">{error}</p>
        ) : (
          <span />
        )}
        <button
          type="submit"
          disabled={submitting || (!fields.title && !fields.summary && !fields.body && !fields.media)}
          className="primary-button"
        >
          {submitting ? "保存中…" : "保存补全"}
        </button>
      </div>
    </form>
  );
}
