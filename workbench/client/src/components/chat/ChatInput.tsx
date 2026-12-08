import { Sparkles, ArrowUp } from "lucide-react";
import { useState, useRef, useEffect, type KeyboardEvent } from "react";

const MAX_MESSAGE_LENGTH = 20_000;

interface Props {
  onSend: (text: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}

export default function ChatInput({ onSend, disabled, autoFocus = true }: Props) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!disabled && autoFocus && ref.current) ref.current.focus();
  }, [disabled, autoFocus]);

  const handleSend = () => {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText("");
    ref.current?.focus();
  };

  const handleKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const canSend = !disabled && text.trim().length > 0;

  return (
    <div className="px-4 pb-3.5 pt-2">
      <div
        className={`flex items-end gap-2.5 px-3 py-2 rounded-2xl bg-white/[0.05] border transition-all duration-200
          ${focused
            ? "border-accent/40 ring-1 ring-accent/25 shadow-[0_8px_24px_rgb(0_0_0_/_0.28)]"
            : "border-white/[0.08] hover:border-white/[0.14]"
          }`}
      >
        <textarea
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKey}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="输入消息，Enter 发送，Shift+Enter 换行…"
          rows={1}
          maxLength={MAX_MESSAGE_LENGTH}
          disabled={disabled}
          className="flex-1 resize-none bg-transparent text-[13px] text-text placeholder:text-white/30 outline-none py-1.5 disabled:opacity-50 leading-relaxed"
        />

        <button
          onClick={handleSend}
          disabled={!canSend}
          className={`shrink-0 w-8 h-8 rounded-full smooth flex items-center justify-center ${
            canSend
              ? "bg-accent text-[#0c2e16] hover:brightness-105 active:scale-95"
              : disabled
                ? "bg-white/[0.06] text-accent-dim/50"
                : "bg-white/[0.06] text-white/25"
          }`}
        >
          {disabled ? (
            <Sparkles className="w-3.5 h-3.5 animate-pulse" />
          ) : (
            <ArrowUp className="w-4 h-4" />
          )}
        </button>
      </div>
    </div>
  );
}
