import { createApp } from "./app.setup.js";

// Where the API runs. In development, http://localhost:3000.
const port = Number(process.env.PORT ?? 3000);

const app = await createApp();
// Run cleanup code (like closing database connections) when the app is stopped.
app.enableShutdownHooks();
await app.listen(port);
