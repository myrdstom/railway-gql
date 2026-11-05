import type { ReactNode } from "react";
import { Stack, Typography } from "@mui/material";
import ErrorIcon from "@mui/icons-material/Error";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import type { Level } from "../lib/limits";

/** A small inline message colored by level (warn / over). Renders nothing otherwise. */
export function LevelNote({ level, children }: { level: Level; children: ReactNode }) {
  if (level !== "warn" && level !== "over") return null;
  const over = level === "over";
  const Icon = over ? ErrorIcon : WarningAmberIcon;
  return (
    <Stack
      direction="row"
      sx={{ alignItems: "center", gap: 0.5, mt: 0.5, color: over ? "error.main" : "warning.main" }}
    >
      <Icon sx={{ fontSize: 16 }} />
      <Typography variant="caption">{children}</Typography>
    </Stack>
  );
}
