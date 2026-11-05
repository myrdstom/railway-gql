import { Button, Skeleton, Stack } from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import ViewInArIcon from "@mui/icons-material/ViewInAr";
import { EmptyState, SectionHeader } from "../../components";
import type { Container } from "../../lib/api";
import { ContainerCard } from "./ContainerCard";

interface ContainerListProps {
  containers: Container[] | null;
  isRemoving: (id: string) => boolean;
  onSpinDown: (id: string) => void;
  onRefresh: () => void;
}

export function ContainerList({ containers, isRemoving, onSpinDown, onRefresh }: ContainerListProps) {
  return (
    <section>
      <SectionHeader
        title="Containers"
        subtitle={
          containers ? `${containers.length} in this project · usage refreshes automatically` : undefined
        }
        action={
          <Button color="inherit" startIcon={<RefreshIcon />} onClick={onRefresh}>
            Refresh
          </Button>
        }
      />

      {containers === null ? (
        <Stack sx={{ gap: 1.5 }}>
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
              removing={isRemoving(c.id)}
              onSpinDown={() => onSpinDown(c.id)}
            />
          ))}
        </Stack>
      )}
    </section>
  );
}
