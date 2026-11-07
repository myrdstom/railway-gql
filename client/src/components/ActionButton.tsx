import { Button, CircularProgress, type ButtonProps } from "@mui/material";

export interface ActionButtonProps extends ButtonProps {
  loading?: boolean;
  loadingText?: string;
}

export function ActionButton({ loading, loadingText, children, disabled, startIcon, ...rest }: ActionButtonProps) {
  return (
    <Button
      {...rest}
      disabled={disabled || loading}
      startIcon={loading ? <CircularProgress size={16} color="inherit" /> : startIcon}
    >
      {loading && loadingText ? loadingText : children}
    </Button>
  );
}
