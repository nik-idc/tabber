import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";

// Where the API runs. In development, http://localhost:3000.
const port = Number(process.env.PORT ?? 3000);

const app = await NestFactory.create(AppModule);
// Every route starts with /api, so the web app and the API can share a domain.
app.setGlobalPrefix("api");
// Run cleanup code (like closing database connections) when the app is stopped.
app.enableShutdownHooks();
await app.listen(port);
