import { Button, Skeleton, Stack } from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import ViewInArIcon from "@mui/icons-material/ViewInAr";
import { EmptyState, SectionHeader } from "../../components";
import type { Container } from "../../lib/api/api";
import { ContainerCard } from "./ContainerCard";
import { PENDING_ID } from "./useContainers/useContainers";

interface ContainerListProps {
  containers: Container[] | null;
  isRemoving: (id: string) => boolean;
  isSavingPort: (id: string) => boolean;
  onSpinDown: (id: string) => void;
  onSetPort: (id: string, port: number) => void;
  onRefresh: () => void;
}

export function ContainerList({
  containers,
  isRemoving,
  isSavingPort,
  onSpinDown,
  onSetPort,
  onRefresh,
}: ContainerListProps) {
  return (
    <section>
      <SectionHeader
        title="Containers"
        subtitle={containers ? `${containers.length} in this project · refreshes automatically` : undefined}
        action={
          <Button color="inherit" startIcon={<RefreshIcon />} onClick={onRefresh}>
            Refresh
          </Button>
        }
      />

      {containers === null ? (
        <Stack sx={{ gap: 1.5 }} data-testid="containers-loading">
          <Skeleton variant="rounded" height={110} />
          <Skeleton variant="rounded" height={110} />
        </Stack>
      ) : containers.length === 0 ? (
        <EmptyState icon={<ViewInArIcon />}>Nothing running. Spin one up above.</EmptyState>
      ) : (
        <Stack sx={{ gap: 1.5 }}>
          {containers.map((c) => (
            <ContainerCard
              key={c.id}
              container={c}
              placeholder={c.id === PENDING_ID}
              removing={isRemoving(c.id)}
              savingPort={isSavingPort(c.id)}
              onSpinDown={() => onSpinDown(c.id)}
              onSetPort={(port) => onSetPort(c.id, port)}
            />
          ))}
        </Stack>
      )}
    </section>
  );
}
