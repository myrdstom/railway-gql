import "dotenv/config";
import { createApp } from "./app.js";
import { PORT, appPassword, guardrails } from "./config.js";
import { startReaper } from "./services/reaper.js";

createApp().listen(PORT, () => {
  const { maxContainers, ttlMinutes } = guardrails();
  console.log(`API listening on http://localhost:${PORT}`);
  console.log(
    `Guardrails: max ${maxContainers} containers, auto-delete ${ttlMinutes > 0 ? `after ${ttlMinutes} min` : "off"}, ` +
      `password ${appPassword() ? "on" : "OFF (set APP_PASSWORD before deploying)"}`,
  );
});

startReaper();
