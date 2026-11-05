import { Alert, LinearProgress, Stack, Typography } from "@mui/material";
import { UsageMeter } from "../../components";
import { formatBytes, formatGb, formatMb } from "../../lib/format";
import { FREE_PLAN, levelFor } from "../../lib/limits";
import type { Preset } from "../../lib/presets";
import type { ImageInfoState } from "./useImageInfo";

/** Shows how the chosen image compares with the Free plan limits before it's spun up. */
export function ImageCheck({ state, preset }: { state: ImageInfoState; preset?: Preset }) {
  if (state.status === "idle") return null;

  if (state.status === "loading") {
    return (
      <Stack sx={{ gap: 1 }}>
        <Typography variant="body2" color="text.secondary">
          Checking image size…
        </Typography>
        <LinearProgress />
      </Stack>
    );
  }

  if (state.status === "error") {
    return (
      <Alert severity="warning">
        Couldn't look up this image: {state.error}. It may be misspelled, private, or have no
        linux/amd64 build. You can still try to spin it up.
      </Alert>
    );
  }

  const imageGb = state.info.sizeBytes / 1e9;
  const ramGb = preset ? preset.typicalRamMb / 1000 : null;

  return (
    <Stack sx={{ gap: 2 }}>
      <UsageMeter
        label="Image size"
        value={imageGb}
        limit={FREE_PLAN.imageGb}
        valueText={formatBytes(state.info.sizeBytes)}
        limitText={`${FREE_PLAN.imageGb} GB`}
        level={levelFor(imageGb, FREE_PLAN.imageGb)}
        hint="Compressed linux/amd64 size, from the image registry."
      />
      {ramGb != null ? (
        <UsageMeter
          label="RAM (typical)"
          value={ramGb}
          limit={FREE_PLAN.memoryGb}
          valueText={`~${formatMb(preset!.typicalRamMb)}`}
          limitText={formatGb(FREE_PLAN.memoryGb)}
          level={levelFor(ramGb, FREE_PLAN.memoryGb)}
          hint="Typical idle usage for this preset; actual usage shows once it runs."
        />
      ) : (
        <Alert severity="info" variant="outlined">
          RAM use for a custom image is only known once it runs. The Free plan caps each container at{" "}
          {formatGb(FREE_PLAN.memoryGb)} RAM; above that it's killed and shows as crashed.
        </Alert>
      )}
    </Stack>
  );
}
