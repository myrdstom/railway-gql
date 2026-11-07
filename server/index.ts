import "dotenv/config";
import { createApp } from "./app.js";
import { PORT, authSettings, guardrails } from "./config.js";
import { startReaper } from "./services/reaper/reaper.js";

const AUTH_STATE = {
  on: "sign-in required",
  off: "OFF (local only; set APP_USERNAME and APP_PASSWORD before deploying)",
  locked: "LOCKED: no APP_PASSWORD set, so every API request is refused",
};

createApp().listen(PORT, () => {
  const { maxContainers, ttlMinutes } = guardrails();
  const auth = authSettings().mode;
  console.log(`API listening on http://localhost:${PORT}`);
  console.log(
    `Guardrails: max ${maxContainers} containers, auto-delete ${ttlMinutes > 0 ? `after ${ttlMinutes} min` : "off"}, ` +
      `auth ${AUTH_STATE[auth]}`,
  );
  if (auth !== "on") console.warn(`Auth is ${auth}.`);
});

startReaper();
