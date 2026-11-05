import { Chip, CircularProgress, type ChipProps } from "@mui/material";

/** Deployment statuses that change on their own (the UI keeps polling while any are shown). */
export const TRANSITIONAL_STATUSES = new Set([
  "QUEUED",
  "WAITING",
  "INITIALIZING",
  "BUILDING",
  "DEPLOYING",
  "REMOVING",
]);

function colorFor(status: string): ChipProps["color"] {
  if (status === "SUCCESS") return "success";
  if (status === "FAILED" || status === "CRASHED") return "error";
  if (TRANSITIONAL_STATUSES.has(status)) return "warning";
  return "default";
}

const LABELS: Record<string, string> = { SUCCESS: "running" };

/** Colored chip for a Railway deployment status, with a spinner while it's in progress. */
export function StatusChip({ status }: { status: string | null }) {
  const s = status ?? "PENDING";
  const busy = TRANSITIONAL_STATUSES.has(s) || status === null;
  return (
    <Chip
      color={colorFor(s)}
      variant={busy ? "outlined" : "filled"}
      label={LABELS[s] ?? s.toLowerCase().replace(/_/g, " ")}
      icon={busy ? <CircularProgress size={12} color="inherit" /> : undefined}
    />
  );
}
