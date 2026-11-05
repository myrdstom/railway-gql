import { Alert, Box, Container as PageContainer, Stack, Typography } from "@mui/material";
import { ContainerList } from "./features/containers/ContainerList";
import { useContainers } from "./features/containers/useContainers";
import { PlanSummary } from "./features/plan/PlanSummary";
import { SpinUpForm } from "./features/spin-up/SpinUpForm";

export default function App() {
  const { containers, error, clearError, creating, isRemoving, refresh, spinUp, spinDown } = useContainers();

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

        <SpinUpForm onSubmit={spinUp} busy={creating} />

        {error && (
          <Alert severity="error" onClose={clearError}>
            {error}
          </Alert>
        )}

        {containers && <PlanSummary containers={containers} />}

        <ContainerList
          containers={containers}
          isRemoving={isRemoving}
          onSpinDown={spinDown}
          onRefresh={refresh}
        />
      </Stack>
    </PageContainer>
  );
}
