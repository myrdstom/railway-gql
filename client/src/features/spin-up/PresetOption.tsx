import type { HTMLAttributes, Key } from "react";
import { Box, Chip, Stack, Typography } from "@mui/material";
import { formatMb } from "../../lib/format";
import type { Preset } from "../../lib/presets";

type LiProps = HTMLAttributes<HTMLLIElement> & { key: Key };

/** One preset in the image dropdown: name, description and its footprint. */
export function PresetOption({ props, preset }: { props: LiProps; preset: Preset }) {
  const { key, ...liProps } = props;
  return (
    <Box component="li" key={key} {...liProps}>
      <Stack sx={{ width: "100%", gap: 0.5, py: 0.25 }}>
        <Stack direction="row" sx={{ justifyContent: "space-between", gap: 1 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {preset.label}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace" }}>
            {preset.image}
          </Typography>
        </Stack>
        <Typography variant="caption" color="text.secondary">
          {preset.description}
        </Typography>
        <Stack direction="row" sx={{ gap: 0.5, flexWrap: "wrap" }}>
          <Chip variant="outlined" label={`${formatMb(preset.imageMb)} image`} />
          <Chip variant="outlined" label={`~${formatMb(preset.typicalRamMb)} RAM`} />
          <Chip variant="outlined" label={preset.port ? `port ${preset.port}` : "private"} />
        </Stack>
      </Stack>
    </Box>
  );
}
