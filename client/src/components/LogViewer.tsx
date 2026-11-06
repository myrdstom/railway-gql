import { useEffect, useRef } from "react";
import { Box, Typography } from "@mui/material";
import { formatTime } from "../lib/format";

export interface LogViewerLine {
  timestamp: string;
  message: string;
  severity: string | null;
}

const isError = (l: LogViewerLine) =>
  /^(error|fatal|crit)/i.test(l.severity ?? "") || /\b(error|fatal|panic|exception)\b/i.test(l.message);

/** Scrollable, monospace log output that sticks to the newest line. */
export function LogViewer({ lines, emptyText = "No logs yet." }: { lines: LogViewerLine[]; emptyText?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [lines]);

  if (lines.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        {emptyText}
      </Typography>
    );
  }

  return (
    <Box
      ref={ref}
      role="log"
      sx={{
        maxHeight: 280,
        overflow: "auto",
        bgcolor: "action.hover",
        borderRadius: 1,
        p: 1.5,
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: 12,
        lineHeight: 1.6,
      }}
    >
      {lines.map((l, i) => (
        <Box
          key={`${l.timestamp}-${i}`}
          sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word", color: isError(l) ? "error.main" : "text.primary" }}
        >
          <Box component="span" sx={{ color: "text.disabled", mr: 1 }}>
            {formatTime(l.timestamp)}
          </Box>
          {l.message}
        </Box>
      ))}
    </Box>
  );
}
