import "dotenv/config";
import { createApp } from "./app.js";
import { PORT } from "./config.js";

createApp().listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
