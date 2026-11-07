import { useState, type ReactNode } from "react";
import { Button, Stack, type ButtonProps } from "@mui/material";
import { ActionButton } from "./ActionButton";

interface ConfirmButtonProps {
  children: ReactNode;
  confirmText: string;
  onConfirm: () => void;
  loading?: boolean;
  loadingText?: string;
  startIcon?: ReactNode;
  color?: ButtonProps["color"];
}

export function ConfirmButton({
  children,
  confirmText,
  onConfirm,
  loading,
  loadingText,
  startIcon,
  color = "error",
}: ConfirmButtonProps) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming && !loading) {
    return (
      <Button variant="outlined" color="inherit" startIcon={startIcon} onClick={() => setConfirming(true)}>
        {children}
      </Button>
    );
  }

  return (
    <Stack direction="row" sx={{ gap: 1 }}>
      <ActionButton
        variant="contained"
        color={color}
        loading={loading}
        loadingText={loadingText}
        onClick={onConfirm}
      >
        {confirmText}
      </ActionButton>
      {!loading && (
        <Button color="inherit" onClick={() => setConfirming(false)}>
          Cancel
        </Button>
      )}
    </Stack>
  );
}
