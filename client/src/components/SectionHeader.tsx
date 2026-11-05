import type { ReactNode } from "react";
import { Stack, Typography } from "@mui/material";

/** Section title with an optional subtitle and right-aligned action. */
export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-end", gap: 2, mb: 1.5 }}>
      <div>
        <Typography variant="h6">{title}</Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary">
            {subtitle}
          </Typography>
        )}
      </div>
      {action}
    </Stack>
  );
}
