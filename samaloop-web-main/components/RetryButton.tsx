"use client";

import PendingButton from "@/components/PendingButton";
import usePendingAction from "@/hooks/usePendingAction";

export default function RetryButton({ className, retry, en }: {
  className?: string;
  retry: () => Promise<unknown>;
  en: boolean;
}) {
  const { pending, start, finish } = usePendingAction<"retry">();

  async function handleRetry() {
    if (!start("retry")) return;
    try {
      await retry();
    } catch {
      // The caller displays the SWR error.
    } finally {
      finish();
    }
  }

  return (
    <PendingButton className={className} onClick={handleRetry} pending={pending !== null} pendingLabel={en ? "Loading…" : "Memuat…"}>
      {en ? "Try again" : "Coba lagi"}
    </PendingButton>
  );
}
