import { Typography } from "@mui/material";
import { InlineNumberEdit } from "../../components";

/** Shows/edits which container port the public URL routes to. */
export function PortEditor({
  port,
  saving,
  onSave,
}: {
  port: number | null;
  saving: boolean;
  onSave: (port: number) => void;
}) {
  return (
    <InlineNumberEdit
      value={port}
      label="Public port"
      saving={saving}
      onSave={onSave}
      editTooltip={port ? "Change public port" : "Add a public URL"}
      helperText="Must match the port the app listens on. A wrong port makes the URL return 502."
      display={
        <Typography variant="body2" color="text.secondary">
          {saving ? "updating port…" : port ? `port ${port}` : "no public URL"}
        </Typography>
      }
    />
  );
}
