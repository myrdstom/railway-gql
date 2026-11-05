import { Button, CircularProgress, type ButtonProps } from "@mui/material";

export interface ActionButtonProps extends ButtonProps {
  /** Shows a spinner, disables the button and swaps the label for `loadingText`. */
  loading?: boolean;
  loadingText?: string;
}

/** A Button with a built-in loading state. */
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
