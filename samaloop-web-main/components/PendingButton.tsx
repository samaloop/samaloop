import type { ComponentPropsWithoutRef } from "react";
import styles from "./PendingButton.module.css";

export function LoadingSpinner() {
  return <span className={styles.spinner} aria-hidden="true" />;
}

export default function PendingButton({
  pending,
  pendingLabel,
  children,
  disabled,
  type = "button",
  ...props
}: ComponentPropsWithoutRef<"button"> & { pending: boolean; pendingLabel: string }) {
  return (
    <button {...props} type={type} disabled={disabled || pending} aria-busy={pending || undefined}>
      {pending ? <><LoadingSpinner />{pendingLabel && <> {pendingLabel}</>}</> : children}
    </button>
  );
}
