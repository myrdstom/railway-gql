import { useMemo } from "react";
import { Alert, AlertTitle, Box, Card, CardContent, Stack, Typography } from "@mui/material";
import { SectionHeader, UsageMeter } from "../../components";
import type { Container } from "../../lib/api";
import { formatGb, formatUsd } from "../../lib/format";
import { FREE_PLAN, levelFor, worstLevel } from "../../lib/limits";
import { containerMetrics, monthlyCost } from "../../lib/metrics";

/** Whole-project check: is everything that's running still within the Free plan? */
export function PlanSummary({ containers }: { containers: Container[] }) {
  const summary = useMemo(() => {
    const perContainer = containers.map((c) => ({ c, metrics: containerMetrics(c) }));
    const overLimits = perContainer.flatMap(({ c, metrics }) =>
      metrics.filter((m) => m.level === "over").map((m) => `${c.name}: ${m.label} (${m.valueText})`),
    );
    const cost = containers.reduce((sum, c) => sum + monthlyCost(c), 0);
    const ramGb = containers.reduce((sum, c) => sum + (c.usage?.memoryGb ?? 0), 0);
    const costLevel = levelFor(cost, FREE_PLAN.monthlyCreditUsd);
    const level = worstLevel([...perContainer.flatMap(({ metrics }) => metrics.map((m) => m.level)), costLevel]);
    return { overLimits, cost, ramGb, costLevel, level };
  }, [containers]);

  if (containers.length === 0) return null;
  const { overLimits, cost, ramGb, costLevel, level } = summary;

  return (
    <section>
      <SectionHeader title="Free plan check" subtitle="Per-container limits and the $1/month usage credit" />
      <Card>
        <CardContent>
          <Stack sx={{ gap: 2 }}>
            {level === "over" ? (
              <Alert severity="error">
                <AlertTitle>Free plan limits exceeded</AlertTitle>
                {overLimits.length > 0 && (
                  <Box component="ul" sx={{ m: 0, pl: 2 }}>
                    {overLimits.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </Box>
                )}
                {costLevel === "over" &&
                  `Running everything all month costs about ${formatUsd(cost)}, more than the ${formatUsd(FREE_PLAN.monthlyCreditUsd)} Free credit. Spin some containers down.`}
              </Alert>
            ) : level === "warn" ? (
              <Alert severity="warning">Close to a Free plan limit. Expand a container's usage to see which.</Alert>
            ) : (
              <Alert severity="success">Everything running fits within the Free plan.</Alert>
            )}

            <UsageMeter
              label="Estimated monthly cost"
              value={cost}
              limit={FREE_PLAN.monthlyCreditUsd}
              valueText={formatUsd(cost)}
              limitText={`${formatUsd(FREE_PLAN.monthlyCreditUsd)} credit`}
              level={costLevel}
              hint="If current RAM, CPU and volume usage were sustained all month, at Railway's rates."
            />
            <Typography variant="caption" color="text.secondary">
              {containers.length} container{containers.length === 1 ? "" : "s"} using {formatGb(ramGb)} RAM in
              total. Each container may use up to {formatGb(FREE_PLAN.memoryGb)} RAM, {FREE_PLAN.vcpu} vCPU and a{" "}
              {FREE_PLAN.imageGb} GB image.
            </Typography>
          </Stack>
        </CardContent>
      </Card>
    </section>
  );
}
