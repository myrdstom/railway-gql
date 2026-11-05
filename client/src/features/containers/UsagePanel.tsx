import { Box, Stack, Typography } from "@mui/material";
import { UsageMeter } from "../../components";
import { formatUsd } from "../../lib/format";
import type { Metric } from "../../lib/metrics";

/** Grid of free-plan meters for one container, plus its estimated monthly cost. */
export function UsagePanel({ metrics, monthlyCost }: { metrics: Metric[]; monthlyCost: number }) {
  return (
    <Stack sx={{ gap: 2 }}>
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
        {metrics.map(({ key, ...m }) => (
          <UsageMeter key={key} {...m} />
        ))}
      </Box>
      <Typography variant="caption" color="text.secondary">
        At current usage this container costs about <strong>{formatUsd(monthlyCost)}/month</strong>. RAM,
        CPU and disk are live samples from Railway, refreshed every few seconds.
      </Typography>
    </Stack>
  );
}
