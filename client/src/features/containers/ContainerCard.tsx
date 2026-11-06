import { useEffect, useMemo, useState } from "react";
import {
  Alert,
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
import { ExpiryChip } from "./ExpiryChip";
import { LogsPanel } from "./LogsPanel";
import { PortEditor } from "./PortEditor";
import { UsagePanel } from "./UsagePanel";

export interface ContainerCardProps {
  container: Container;
  removing?: boolean;
  savingPort?: boolean;
  /** Optimistic placeholder while Railway creates the service: actions disabled. */
  placeholder?: boolean;
  onSpinDown: () => void;
  onSetPort: (port: number) => void;
}

const isFailed = (status: string | null) => status === "CRASHED" || status === "FAILED";

export function ContainerCard({
  container: c,
  removing = false,
  savingPort = false,
  placeholder = false,
  onSpinDown,
  onSetPort,
}: ContainerCardProps) {
  const metrics = useMemo(() => containerMetrics(c), [c]);
  const level = worstLevel(metrics.map((m) => m.level));
  const cost = monthlyCost(c);
  const overCount = metrics.filter((m) => m.level === "over").length;
  const failed = isFailed(c.status);

  // Open the relevant panel automatically: usage when over a limit, logs when it crashed.
  const [usageOpen, setUsageOpen] = useState(level === "over");
  const [logsOpen, setLogsOpen] = useState(failed);
  useEffect(() => {
    if (level === "over") setUsageOpen(true);
  }, [level]);
  useEffect(() => {
    if (failed) setLogsOpen(true);
  }, [failed]);

  return (
    <Card
      aria-busy={placeholder}
      sx={{ borderColor: level === "over" || failed ? "error.main" : undefined, opacity: placeholder ? 0.7 : 1 }}
    >
      <CardContent sx={{ pb: 1 }}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {c.name}
          </Typography>
          <StatusChip status={removing ? "REMOVING" : c.status} />
          <LevelChip level={level} label={overCount > 1 ? `Over ${overCount} free limits` : undefined} />
          {!placeholder && <ExpiryChip expiresAt={c.expiresAt} />}
        </Stack>

        <Stack direction="row" sx={{ gap: 2, mt: 0.5, flexWrap: "wrap", alignItems: "center", color: "text.secondary" }}>
          <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
            {c.image ?? "unknown image"}
          </Typography>
          {c.url && (
            <Link
              href={c.url}
              target="_blank"
              rel="noreferrer"
              variant="body2"
              sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, overflowWrap: "anywhere" }}
            >
              {c.url.replace("https://", "")}
              <OpenInNewIcon sx={{ fontSize: 14 }} />
            </Link>
          )}
          {!placeholder && <PortEditor port={c.port} saving={savingPort} onSave={onSetPort} />}
          {cost > 0 && <Typography variant="body2">~{formatUsd(cost)}/mo</Typography>}
        </Stack>

        {placeholder && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Creating the service on Railway…
          </Typography>
        )}
        {failed && !removing && (
          <Alert severity="error" sx={{ mt: 1.5 }}>
            This container {c.status === "CRASHED" ? "crashed" : "failed to deploy"}. The logs below usually say
            why: often a missing environment variable, too little RAM, or a wrong start command.
          </Alert>
        )}
      </CardContent>

      {!placeholder && (
        <CardActions sx={{ justifyContent: "space-between", px: 2, pb: 1.5, flexWrap: "wrap", gap: 1 }}>
          <Stack direction="row" sx={{ gap: 0.5 }}>
            <ExpandToggle expanded={usageOpen} onToggle={() => setUsageOpen((o) => !o)}>
              Usage
            </ExpandToggle>
            <ExpandToggle expanded={logsOpen} onToggle={() => setLogsOpen((o) => !o)}>
              Logs
            </ExpandToggle>
          </Stack>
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
      )}

      <Collapse in={usageOpen && !placeholder} unmountOnExit>
        <Divider />
        <CardContent>
          <UsagePanel metrics={metrics} monthlyCost={cost} />
        </CardContent>
      </Collapse>
      <Collapse in={logsOpen && !placeholder} unmountOnExit>
        <Divider />
        <CardContent>
          <LogsPanel containerId={c.id} />
        </CardContent>
      </Collapse>
    </Card>
  );
}
