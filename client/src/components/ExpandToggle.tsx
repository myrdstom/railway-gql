import { Button, type ButtonProps } from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";

interface ExpandToggleProps extends Omit<ButtonProps, "onClick" | "onToggle"> {
  expanded: boolean;
  onToggle: () => void;
}

export function ExpandToggle({ expanded, onToggle, children, ...rest }: ExpandToggleProps) {
  return (
    <Button
      color="inherit"
      aria-expanded={expanded}
      onClick={onToggle}
      endIcon={
        <ExpandMoreIcon
          sx={{ transition: "transform 150ms", transform: expanded ? "rotate(180deg)" : "none" }}
        />
      }
      {...rest}
    >
      {children}
    </Button>
  );
}
