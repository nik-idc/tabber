import { Controller, Get } from "@nestjs/common";

/** Tells whether the API is running, for hosting and monitoring tools. */
@Controller("health")
export class HealthController {
  @Get()
  check() {
    // Nest sends returned objects as JSON.
    return { status: "ok" };
  }
}
