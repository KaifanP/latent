import { useEffect, useRef, useState } from "react";
import { SfIcon } from "@/components/icons/SfIcon";
import { cn } from "@/lib/utils";

interface Props {
  placeholder: string;
  onSend: (text: string) => void;
  className?: string;
  maxWidthClass?: string;
  centered?: boolean;
  disabled?: boolean;
  value?: string;
  onChange?: (value: string) => void;
  /** When false, a failed send can keep the instruction in the field. */
  clearOnSend?: boolean;
}

export function Composer({
  placeholder,
  onSend,
  className,
  maxWidthClass = "max-w-3xl",
  centered = false,
  disabled = false,
  value: controlledValue,
  onChange: controlledOnChange,
  clearOnSend = true,
}: Props) {
  const isControlled = controlledValue !== undefined;
  const [internalValue, setInternalValue] = useState("");
  const currentValue = isControlled ? controlledValue : internalValue;
  const taRef = useRef<HTMLTextAreaElement>(null);

  const updateValue = (next: string) => {
    if (isControlled) {
      controlledOnChange?.(next);
    } else {
      setInternalValue(next);
    }
  };

  useEffect(() => {
    if (taRef.current) {
      taRef.current.style.height = "auto";
      taRef.current.style.height = `${taRef.current.scrollHeight}px`;
    }
  }, [currentValue]);

  const submit = () => {
    const trimmed = currentValue.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    if (!clearOnSend) return;
    updateValue("");
    if (taRef.current) taRef.current.style.height = "auto";
  };

  return (
    <div
      className={cn(
        "absolute inset-x-0 bottom-0 bg-gradient-to-t from-canvas via-canvas/95 to-transparent px-4 pb-4 pt-8 sm:px-6",
        className,
      )}
    >
      <div
        className={cn(
          "widget widget-glass flex w-full items-end rounded-[26px] p-1.5 pl-4 focus-within:shadow-[0_0_0_0.5px_rgba(152,95,72,0.35),0_18px_36px_-22px_rgba(90,72,60,0.28)]",
          centered && "mx-auto",
          maxWidthClass,
        )}
      >
        <textarea
          ref={taRef}
          rows={1}
          value={currentValue}
          disabled={disabled}
          placeholder={placeholder}
          className="max-h-32 min-h-[2.5rem] flex-1 resize-none bg-transparent py-2.5 text-[15px] outline-none disabled:opacity-50"
          onChange={(e) => {
            updateValue(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <button
          type="button"
          aria-label="发送"
          disabled={disabled}
          onClick={submit}
          className="mb-0.5 flex h-9 w-9 items-center justify-center rounded-full bg-accent text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] hover:brightness-110 disabled:opacity-40"
        >
          <SfIcon className="h-[18px] w-[18px] text-white">
            <line x1="12" y1="19" x2="12" y2="5" />
            <polyline points="5 12 12 5 19 12" />
          </SfIcon>
        </button>
      </div>
    </div>
  );
}
