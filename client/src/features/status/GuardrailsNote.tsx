import { Stack, Typography } from "@mui/material";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import type { AppStatus } from "../../lib/api";

/** One line describing the server's limits and remaining API quota. */
export function GuardrailsNote({ status, count }: { status: AppStatus; count: number }) {
  const { maxContainers, ttlMinutes } = status.guardrails;
  const { remaining, limit } = status.rateLimit;

  const parts = [
    `${count} of ${maxContainers} containers in use`,
    ttlMinutes > 0 ? `each is deleted after ${ttlMinutes} min` : "no auto-delete",
  ];
  if (remaining !== null && limit !== null) parts.push(`${remaining}/${limit} API requests left this hour`);

  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 0.75, color: "text.secondary" }}>
      <ShieldOutlinedIcon sx={{ fontSize: 16 }} />
      <Typography variant="caption">{parts.join(" · ")}</Typography>
    </Stack>
  );
}
