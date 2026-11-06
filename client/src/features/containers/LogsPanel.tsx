import { Alert, Button, Skeleton, Stack } from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import { LogViewer, SectionHeader } from "../../components";
import { useLogs } from "./useLogs";

/** Latest deployment logs for one container, fetched when the panel opens. */
export function LogsPanel({ containerId }: { containerId: string }) {
  const { lines, error, loading, reload } = useLogs(containerId, true);

  return (
    <Stack sx={{ gap: 1 }}>
      <SectionHeader
        title="Logs"
        subtitle="Latest deployment, newest at the bottom"
        action={
          <Button size="small" color="inherit" startIcon={<RefreshIcon />} onClick={reload} disabled={loading}>
            Reload
          </Button>
        }
      />
      {error ? (
        <Alert severity="warning">Couldn't load logs: {error}</Alert>
      ) : lines === null ? (
        <Skeleton variant="rounded" height={120} />
      ) : (
        <LogViewer lines={lines} emptyText="No logs yet. The container may still be starting." />
      )}
    </Stack>
  );
}
