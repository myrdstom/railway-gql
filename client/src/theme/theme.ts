import { createTheme, type PaletteMode } from "@mui/material";

/** App-wide MUI theme: palette, shape, typography and default component styles. */
export function createAppTheme(mode: PaletteMode) {
  const dark = mode === "dark";

  return createTheme({
    palette: {
      mode,
      primary: { main: dark ? "#a78bfa" : "#7c3aed" },
      background: dark
        ? { default: "#13111a", paper: "#1c1926" }
        : { default: "#f6f5f8", paper: "#ffffff" },
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
      h4: { fontWeight: 700, letterSpacing: "-0.02em" },
      h6: { fontWeight: 600 },
      button: { textTransform: "none", fontWeight: 600 },
    },
    components: {
      MuiButton: { defaultProps: { disableElevation: true } },
      MuiCard: { defaultProps: { variant: "outlined" } },
      MuiTextField: { defaultProps: { size: "small", fullWidth: true } },
      MuiChip: { defaultProps: { size: "small" }, styleOverrides: { label: { fontWeight: 600 } } },
      MuiLinearProgress: { styleOverrides: { root: { height: 8, borderRadius: 4 } } },
      MuiTooltip: { defaultProps: { arrow: true } },
    },
  });
}
