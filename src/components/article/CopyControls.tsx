"use client";
import { useState } from "react";

type Result = { copied: true } | { copied: false; value: string } | null;

/** Copies text; when the browser blocks the clipboard, shows the text to select instead (as the design does). */
function useCopy() {
  const [result, setResult] = useState<Result>(null);
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setResult({ copied: true });
    } catch {
      setResult({ copied: false, value: text });
    }
  }
  return { copy, result };
}

export function CopyLink({ url }: { url: string }) {
  const { copy, result } = useCopy();
  return (
    <div className="post-copy-link">
      <button type="button" className="button button-outline" onClick={() => copy(url)}>
        Copy link
      </button>
      <span className="post-copy-status" role="status">
        {result && (result.copied ? "Link copied" : "Select and copy the page link below")}
      </span>
      {result && !result.copied && (
        <input type="url" aria-label="Page link" className="post-share-url" readOnly value={result.value} onFocus={(e) => e.currentTarget.select()} />
      )}
    </div>
  );
}

export function CopyPrompt({ prompt }: { prompt: string }) {
  const { copy, result } = useCopy();
  return (
    <>
      <button type="button" className="post-copy-prompt" onClick={() => copy(prompt)}>
        Copy prompt
      </button>
      <span className="post-copy-status" role="status">
        {result && (result.copied ? "Prompt copied" : "Select and copy the prompt below")}
      </span>
      {result && !result.copied && (
        <textarea className="post-prompt-fallback" aria-label="Article prompt" rows={4} readOnly value={result.value} onFocus={(e) => e.currentTarget.select()} />
      )}
    </>
  );
}
