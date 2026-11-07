import { Alert, Box, Container as PageContainer, Stack, Typography } from "@mui/material";
import { ContainerList } from "./features/containers/ContainerList";
import { useContainers } from "./features/containers/useContainers";
import { PlanSummary } from "./features/plan/PlanSummary";
import { SpinUpForm } from "./features/spin-up/SpinUpForm";
import { GuardrailsNote } from "./features/status/GuardrailsNote";
import { RateLimitBanner } from "./features/status/RateLimitBanner";
import { useAppStatus } from "./features/status/useAppStatus";

export function capacityMessage(count: number, max: number | undefined): string | null {
  if (max === undefined || count < max) return null;
  return `You're at the limit of ${max} container${max === 1 ? "" : "s"}. Spin one down to start another.`;
}

export default function App() {
  const c = useContainers();
  const status = useAppStatus();
  const count = c.containers?.length ?? 0;

  return (
    <PageContainer maxWidth="md" sx={{ py: { xs: 4, sm: 6 } }}>
      <Stack sx={{ gap: 4 }}>
        <Box component="header">
          <Typography variant="h4" component="h1">
            Spinner
          </Typography>
          <Typography color="text.secondary">
            Spin Docker containers up and down on Railway through its GraphQL API.
          </Typography>
        </Box>

        <Stack sx={{ gap: 1 }}>
          <SpinUpForm
            onSubmit={c.spinUp}
            busy={c.creating}
            blockedReason={capacityMessage(count, status?.guardrails.maxContainers)}
          />
          {status && <GuardrailsNote status={status} count={count} />}
        </Stack>

        <RateLimitBanner until={c.rateLimitedUntil} />
        {c.error && (
          <Alert severity="error" onClose={c.clearError}>
            {c.error}
          </Alert>
        )}

        {c.containers && <PlanSummary containers={c.containers} />}

        <ContainerList
          containers={c.shown}
          isRemoving={c.isRemoving}
          isSavingPort={c.isSavingPort}
          onSpinDown={c.spinDown}
          onSetPort={c.setPort}
          onRefresh={c.refresh}
        />
      </Stack>
    </PageContainer>
  );
}
