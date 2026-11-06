import { useState, type FormEvent } from "react";
import { Alert, Card, CardContent, InputAdornment, Stack, TextField } from "@mui/material";
import RocketLaunchIcon from "@mui/icons-material/RocketLaunch";
import { ActionButton } from "../../components";
import type { SpinUpInput } from "../../lib/api";
import { FREE_PLAN, levelFor } from "../../lib/limits";
import { PRESETS, findPreset } from "../../lib/presets";
import { ImageCheck } from "./ImageCheck";
import { ImagePicker } from "./ImagePicker";
import { useImageInfo } from "./useImageInfo";

const NAME_PATTERN = "[a-z0-9]([a-z0-9\\-]{0,28}[a-z0-9])?";
const DEFAULT = PRESETS.find((p) => p.image === "nginx:alpine") ?? PRESETS[0];

interface SpinUpFormProps {
  onSubmit: (input: SpinUpInput) => void;
  busy: boolean;
  /** Set when the container cap is reached: explains why spin-up is disabled. */
  blockedReason?: string | null;
}

export function SpinUpForm({ onSubmit, busy, blockedReason }: SpinUpFormProps) {
  const [image, setImage] = useState(DEFAULT.image);
  const [name, setName] = useState("");
  const [port, setPort] = useState(String(DEFAULT.port ?? ""));

  const preset = findPreset(image);
  const imageState = useImageInfo(image);
  const overImageLimit =
    imageState.status === "ok" && levelFor(imageState.info.sizeBytes / 1e9, FREE_PLAN.imageGb) === "over";

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit({
      image: image.trim(),
      name: name.trim() || undefined,
      port: port.trim() ? Number(port) : undefined,
    });
  }

  return (
    <Card component="form" onSubmit={submit}>
      <CardContent>
        <Stack sx={{ gap: 2.5 }}>
          <ImagePicker
            image={image}
            onImageChange={setImage}
            onPresetSelect={(p) => setPort(p.port ? String(p.port) : "")}
          />

          <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2 }}>
            <TextField
              label="Name (optional)"
              value={name}
              onChange={(e) => setName(e.target.value.toLowerCase())}
              placeholder="random"
              slotProps={{
                input: { startAdornment: <InputAdornment position="start">spin-</InputAdornment> },
                htmlInput: { pattern: NAME_PATTERN, maxLength: 30 },
              }}
              helperText="Lowercase letters, digits and dashes"
            />
            <TextField
              label="Public port"
              value={port}
              onChange={(e) => setPort(e.target.value.replace(/\D/g, "").slice(0, 5))}
              placeholder="none"
              slotProps={{ htmlInput: { inputMode: "numeric" } }}
              helperText={port ? "Port the app listens on" : "No public URL"}
              sx={{ maxWidth: { sm: 180 } }}
            />
          </Stack>

          <ImageCheck state={imageState} preset={preset} />

          {overImageLimit && (
            <Alert severity="error">
              This image is larger than the Free plan's {FREE_PLAN.imageGb} GB image limit, so the
              deploy will fail on the Free plan. It needs Hobby or above.
            </Alert>
          )}

          {blockedReason && <Alert severity="info">{blockedReason}</Alert>}

          <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
            <ActionButton
              type="submit"
              variant="contained"
              size="large"
              color={overImageLimit ? "error" : "primary"}
              disabled={!image.trim() || !!blockedReason}
              loading={busy}
              loadingText="Spinning up…"
              startIcon={<RocketLaunchIcon />}
            >
              {overImageLimit ? "Spin up anyway" : "Spin up"}
            </ActionButton>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
