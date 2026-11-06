import { useState, type FormEvent, type ReactNode } from "react";
import { Button, IconButton, Stack, TextField, Tooltip } from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import { ActionButton } from "./ActionButton";

interface InlineNumberEditProps {
  /** What's shown when not editing. */
  display: ReactNode;
  value: number | null;
  label: string;
  min?: number;
  max?: number;
  saving?: boolean;
  helperText?: string;
  editTooltip?: string;
  onSave: (value: number) => void;
}

/** Shows a value with an edit button; editing swaps in a number field with Save / Cancel. */
export function InlineNumberEdit({
  display,
  value,
  label,
  min = 1,
  max = 65535,
  saving,
  helperText,
  editTooltip = "Edit",
  onSave,
}: InlineNumberEditProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value?.toString() ?? "");

  const n = Number(draft);
  const valid = draft !== "" && Number.isInteger(n) && n >= min && n <= max;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    onSave(n);
    setEditing(false);
  }

  if (!editing) {
    return (
      <Stack direction="row" sx={{ alignItems: "center", gap: 0.25 }}>
        {display}
        <Tooltip title={editTooltip}>
          <IconButton
            size="small"
            aria-label={editTooltip}
            disabled={saving}
            onClick={() => {
              setDraft(value?.toString() ?? "");
              setEditing(true);
            }}
          >
            <EditIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      </Stack>
    );
  }

  return (
    <Stack component="form" onSubmit={submit} direction="row" sx={{ alignItems: "flex-start", gap: 1 }}>
      <TextField
        autoFocus
        label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 5))}
        error={draft !== "" && !valid}
        helperText={helperText}
        slotProps={{ htmlInput: { inputMode: "numeric" } }}
        sx={{ width: 220 }}
      />
      <ActionButton type="submit" variant="contained" disabled={!valid} loading={saving}>
        Save
      </ActionButton>
      <Button color="inherit" onClick={() => setEditing(false)}>
        Cancel
      </Button>
    </Stack>
  );
}
