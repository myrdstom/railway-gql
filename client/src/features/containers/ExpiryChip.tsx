import { Chip, Tooltip } from "@mui/material";
import TimerOutlinedIcon from "@mui/icons-material/TimerOutlined";
import { formatDuration } from "../../lib/format";
import { useNow } from "../../lib/useNow";

/** Countdown until the server auto-deletes this container. */
export function ExpiryChip({ expiresAt }: { expiresAt: string | null }) {
  const now = useNow(30_000);
  if (!expiresAt) return null;

  const left = Date.parse(expiresAt) - now;
  const soon = left < 5 * 60_000;
  return (
    <Tooltip title={`Deleted automatically at ${new Date(expiresAt).toLocaleTimeString()} to keep costs down`}>
      <Chip
        variant="outlined"
        color={soon ? "warning" : "default"}
        icon={<TimerOutlinedIcon />}
        label={left > 0 ? `deletes in ${formatDuration(left)}` : "deleting soon"}
      />
    </Tooltip>
  );
}
