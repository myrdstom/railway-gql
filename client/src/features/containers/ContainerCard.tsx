import { useEffect, useMemo, useState } from "react";
import {
  Card,
  CardActions,
  CardContent,
  Collapse,
  Divider,
  Link,
  Stack,
  Typography,
} from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import PowerSettingsNewIcon from "@mui/icons-material/PowerSettingsNew";
import { ConfirmButton, ExpandToggle, LevelChip, StatusChip } from "../../components";
import type { Container } from "../../lib/api";
import { formatUsd } from "../../lib/format";
import { worstLevel } from "../../lib/limits";
import { containerMetrics, monthlyCost } from "../../lib/metrics";
import { UsagePanel } from "./UsagePanel";

interface ContainerCardProps {
  container: Container;
  removing: boolean;
  onSpinDown: () => void;
}

export function ContainerCard({ container: c, removing, onSpinDown }: ContainerCardProps) {
  const metrics = useMemo(() => containerMetrics(c), [c]);
  const level = worstLevel(metrics.map((m) => m.level));
  const cost = monthlyCost(c);
  const overCount = metrics.filter((m) => m.level === "over").length;

  // Open the usage panel automatically when a limit is exceeded.
  const [expanded, setExpanded] = useState(level === "over");
  useEffect(() => {
    if (level === "over") setExpanded(true);
  }, [level]);

  return (
    <Card sx={{ borderColor: level === "over" ? "error.main" : undefined }}>
      <CardContent sx={{ pb: 1 }}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {c.name}
          </Typography>
          <StatusChip status={removing ? "REMOVING" : c.status} />
          <LevelChip
            level={level}
            label={overCount > 1 ? `Over ${overCount} free limits` : undefined}
          />
        </Stack>

        <Stack
          direction="row"
          sx={{ gap: 2, mt: 0.5, flexWrap: "wrap", color: "text.secondary", typography: "body2" }}
        >
          <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
            {c.image ?? "unknown image"}
          </Typography>
          {c.url && (
            <Link href={c.url} target="_blank" rel="noreferrer" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, overflowWrap: "anywhere" }}>
              {c.url.replace("https://", "")}
              <OpenInNewIcon sx={{ fontSize: 14 }} />
            </Link>
          )}
          {cost > 0 && <span>~{formatUsd(cost)}/mo</span>}
        </Stack>
      </CardContent>

      <CardActions sx={{ justifyContent: "space-between", px: 2, pb: 1.5 }}>
        <ExpandToggle expanded={expanded} onToggle={() => setExpanded((e) => !e)}>
          Usage
        </ExpandToggle>
        <ConfirmButton
          confirmText="Delete it"
          onConfirm={onSpinDown}
          loading={removing}
          loadingText="Spinning down…"
          startIcon={<PowerSettingsNewIcon />}
        >
          Spin down
        </ConfirmButton>
      </CardActions>

      <Collapse in={expanded} unmountOnExit>
        <Divider />
        <CardContent>
          <UsagePanel metrics={metrics} monthlyCost={cost} />
        </CardContent>
      </Collapse>
    </Card>
  );
}
