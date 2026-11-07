import { Box, Stack, Typography } from "@mui/material";
import { UsageMeter } from "../../components";
import { formatUsd } from "../../lib/format";
import type { Metric } from "../../lib/metrics";

/** What each number actually is, so nobody reads a sample as a guarantee. */
export const USAGE_NOTES = [
  "RAM, CPU and disk are Railway's latest samples, taken about once a minute, so they lag slightly.",
  "Image size is the compressed download size; unpacked on disk it is usually 2–3× larger.",
  "Monthly cost assumes current usage continues all month at Railway's published rates.",
];

/** Grid of free-plan meters for one container, plus its estimated monthly cost. */
export function UsagePanel({ metrics, monthlyCost }: { metrics: Metric[]; monthlyCost: number }) {
  return (
    <Stack sx={{ gap: 2 }}>
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
        {metrics.map(({ key, ...m }) => (
          <UsageMeter key={key} {...m} />
        ))}
      </Box>
      <Typography variant="body2">
        At current usage this container costs about <strong>{formatUsd(monthlyCost)}/month</strong>.
      </Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5, color: "text.secondary", typography: "caption" }}>
        {USAGE_NOTES.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </Box>
    </Stack>
  );
}
