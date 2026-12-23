"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type TurnstileApi = {
  render(element: HTMLElement, options: {
    sitekey: string;
    language: string;
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => void;
  }): string;
  remove(id: string): void;
};

export default function Turnstile({ siteKey, en, onToken }: {
  siteKey: string;
  en: boolean;
  onToken: (token: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
    if (!ready || !api || !container.current) return;
    let active = true;
    const id = api.render(container.current, {
      sitekey: siteKey,
      language: en ? "en" : "id",
      callback: token => {
        if (!active) return;
        setFailed(false);
        onToken(token);
      },
      "expired-callback": () => { if (active) onToken(""); },
      "error-callback": () => {
        if (!active) return;
        onToken("");
        setFailed(true);
      },
    });
    return () => {
      active = false;
      api.remove(id);
    };
  }, [ready, siteKey, en, onToken]);

  return <div>
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      onReady={() => setReady(true)} onError={() => setFailed(true)} />
    <div ref={container} />
    {failed && <p role="status">{en
      ? "Verification is unavailable. If it doesn’t retry automatically, reload the page."
      : "Verifikasi belum tersedia. Jika tidak mencoba lagi secara otomatis, muat ulang halaman."}</p>}
  </div>;
}
