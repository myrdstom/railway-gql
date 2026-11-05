import { Box, LinearProgress, Stack, Tooltip, Typography } from "@mui/material";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { LEVEL_COLOR, type Level } from "../lib/limits";
import { LevelNote } from "./LevelNote";

export interface UsageMeterProps {
  label: string;
  /** Current value, in the same unit as `limit`. null = no data. */
  value: number | null;
  limit: number;
  valueText: string;
  limitText: string;
  level: Level;
  hint?: string;
}

/** Labeled progress bar of a value against a limit, colored and annotated by level. */
export function UsageMeter({ label, value, limit, valueText, limitText, level, hint }: UsageMeterProps) {
  const pct = value == null ? 0 : (value / limit) * 100;

  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", gap: 1 }}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 0.5 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {label}
          </Typography>
          {hint && (
            <Tooltip title={hint}>
              <InfoOutlinedIcon sx={{ fontSize: 15, color: "text.disabled" }} />
            </Tooltip>
          )}
        </Stack>
        <Typography
          variant="body2"
          sx={{ textAlign: "right", color: level === "over" ? "error.main" : "text.secondary" }}
        >
          {valueText}
          <Box component="span" sx={{ color: "text.disabled" }}>
            {" "}/ {limitText}
          </Box>
        </Typography>
      </Stack>

      <LinearProgress
        variant="determinate"
        value={Math.min(100, pct)}
        color={LEVEL_COLOR[level]}
        aria-label={`${label}: ${valueText} of ${limitText}`}
        sx={{ mt: 0.75, opacity: value == null ? 0.3 : 1 }}
      />

      <LevelNote level={level}>
        {level === "over"
          ? `Over the Free plan limit of ${limitText}`
          : `At ${Math.round(pct)}% of the Free plan limit`}
      </LevelNote>
    </Box>
  );
}
