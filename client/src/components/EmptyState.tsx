import type { ReactNode } from "react";
import { Box, Typography } from "@mui/material";

export function EmptyState({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <Box
      sx={{
        border: 1,
        borderStyle: "dashed",
        borderColor: "divider",
        borderRadius: 2,
        p: 4,
        textAlign: "center",
        color: "text.secondary",
      }}
    >
      {icon && <Box sx={{ mb: 1, "& svg": { fontSize: 36, opacity: 0.6 } }}>{icon}</Box>}
      <Typography variant="body2">{children}</Typography>
    </Box>
  );
}
