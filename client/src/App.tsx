import type { ReactNode } from "react";
import { Alert, Box, Button, CircularProgress, Container as PageContainer, Stack, Typography } from "@mui/material";
import LogoutIcon from "@mui/icons-material/Logout";
import { LoginPage } from "./features/auth/LoginPage";
import { useSession } from "./features/auth/useSession";
import { ContainerList } from "./features/containers/ContainerList";
import { useContainers } from "./features/containers/useContainers/useContainers";
import { PlanSummary } from "./features/plan/PlanSummary";
import { SpinUpForm } from "./features/spin-up/SpinUpForm";
import { GuardrailsNote } from "./features/status/GuardrailsNote";
import { RateLimitBanner } from "./features/status/RateLimitBanner";
import { useAppStatus } from "./features/status/useAppStatus";

export function capacityMessage(count: number, max: number | undefined): string | null {
  if (max === undefined || count < max) return null;
  return `You're at the limit of ${max} container${max === 1 ? "" : "s"}. Spin one down to start another.`;
}

function Centered({ children }: { children: ReactNode }) {
  return <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", px: 2 }}>{children}</Box>;
}

export default function App() {
  const { state, login, logout, retry } = useSession();

  if (state.status === "loading") {
    return (
      <Centered>
        <CircularProgress aria-label="Loading" />
      </Centered>
    );
  }
  if (state.status === "error") {
    return (
      <Centered>
        <Alert severity="error" action={<Button onClick={retry}>Retry</Button>}>
          Couldn't reach the server: {state.error}
        </Alert>
      </Centered>
    );
  }

  const { session } = state;
  if (session.locked) {
    return (
      <Centered>
        <Alert severity="warning">
          Sign-in isn't configured on this server. Set APP_USERNAME and APP_PASSWORD, then redeploy.
        </Alert>
      </Centered>
    );
  }
  if (!session.authenticated) return <LoginPage onLogin={login} />;

  return <Dashboard username={session.authRequired ? session.username : null} onLogout={logout} />;
}

export function Dashboard({ username, onLogout }: { username: string | null; onLogout: () => void }) {
  const c = useContainers();
  const status = useAppStatus();
  const count = c.containers?.length ?? 0;

  return (
    <PageContainer maxWidth="md" sx={{ py: { xs: 4, sm: 6 } }}>
      <Stack sx={{ gap: 4 }}>
        <Stack component="header" direction="row" sx={{ gap: 2, justifyContent: "space-between", alignItems: "flex-start" }}>
          <Box>
            <Typography variant="h4" component="h1">
              Spinner
            </Typography>
            <Typography color="text.secondary">
              Spin Docker containers up and down on Railway through its GraphQL API.
            </Typography>
          </Box>
          {username !== null && (
            <Button onClick={onLogout} startIcon={<LogoutIcon />} color="inherit" sx={{ flexShrink: 0 }}>
              Sign out
            </Button>
          )}
        </Stack>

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
