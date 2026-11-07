import { useState, type FormEvent } from "react";
import { Alert, Box, Card, CardContent, Stack, TextField, Typography } from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { ActionButton } from "../../components";

interface LoginPageProps {
  onLogin: (username: string, password: string) => Promise<void>;
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onLogin(username.trim(), password);
    } catch (err) {
      setError((err as Error).message);
      setPassword("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", px: 2 }}>
      <Card component="form" onSubmit={submit} sx={{ width: "100%", maxWidth: 380 }}>
        <CardContent>
          <Stack sx={{ gap: 2.5 }}>
            <Stack direction="row" sx={{ gap: 1.5, alignItems: "center" }}>
              <LockOutlinedIcon color="primary" />
              <Box>
                <Typography variant="h5" component="h1">
                  Spinner
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Sign in to manage containers
                </Typography>
              </Box>
            </Stack>

            {error && <Alert severity="error">{error}</Alert>}

            <TextField
              label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
              required
            />
            <TextField
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <ActionButton type="submit" variant="contained" size="large" loading={busy} loadingText="Signing in…">
              Sign in
            </ActionButton>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
