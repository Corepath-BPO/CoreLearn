import { Module } from "@nestjs/common";

import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { SessionService } from "./session.service.js";

@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionService],
  // SessionService is exported because the globally-registered SessionGuard
  // needs it, and a guard registered with APP_GUARD is resolved from the root
  // module's injector rather than from this one.
  exports: [SessionService],
})
export class AuthModule {}
