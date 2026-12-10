"use client";

import { useCallback, useRef, useState } from "react";

export default function usePendingAction<Action extends string>() {
  const lock = useRef<Action | null>(null);
  const [pending, setPending] = useState<Action | null>(null);

  const start = useCallback((action: Action) => {
    if (lock.current !== null) return false;
    lock.current = action;
    setPending(action);
    return true;
  }, []);

  const finish = useCallback(() => {
    lock.current = null;
    setPending(null);
  }, []);

  return { pending, start, finish };
}
