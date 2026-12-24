import { Module } from "@nestjs/common";

import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { FrontDoorController } from "./front-door.controller.js";
import { FrontDoorService } from "./front-door.service.js";
import { SessionService } from "./session.service.js";
import { SignupController } from "./signup.controller.js";
import { SignupService } from "./signup.service.js";
import { SignInFailures } from "./sign-in-failures.js";

@Module({
  controllers: [AuthController, FrontDoorController, SignupController],
  providers: [
    AuthService,
    FrontDoorService,
    SessionService,
    SignInFailures,
    SignupService,
  ],
  // SessionService is exported because the globally-registered SessionGuard
  // needs it, and a guard registered with APP_GUARD is resolved from the root
  // module's injector rather than from this one.
  exports: [SessionService],
})
export class AuthModule {}
