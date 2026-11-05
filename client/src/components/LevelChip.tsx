import { Chip } from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorIcon from "@mui/icons-material/Error";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import type { Level } from "../lib/limits";

const CONFIG = {
  ok: { color: "success", icon: <CheckCircleIcon />, label: "Within free plan" },
  warn: { color: "warning", icon: <WarningAmberIcon />, label: "Near free limit" },
  over: { color: "error", icon: <ErrorIcon />, label: "Over free limit" },
} as const;

/** Summarizes a free-plan level as a chip. Renders nothing for "unknown". */
export function LevelChip({ level, label }: { level: Level; label?: string }) {
  if (level === "unknown") return null;
  const c = CONFIG[level];
  return <Chip color={c.color} variant="outlined" icon={c.icon} label={label ?? c.label} />;
}
