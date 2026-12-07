"use client";
import { useEffect, useState } from "react";

/** Announces short confirmations ("Saved to your reading list") politely to screen readers. */
export function Toaster() {
  const [message, setMessage] = useState<{ text: string; key: number } | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const onToast = (e: Event) => {
      clearTimeout(timer);
      setMessage({ text: (e as CustomEvent<string>).detail, key: Date.now() });
      timer = setTimeout(() => setMessage(null), 2600);
    };
    window.addEventListener("tt-toast", onToast);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("tt-toast", onToast);
    };
  }, []);

  return (
    <div className="toast-container" role="status" aria-live="polite">
      {message && (
        <span key={message.key} className="toast">
          {message.text}
        </span>
      )}
    </div>
  );
}
