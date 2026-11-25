import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
  RequestMethod,
} from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";

import { AuthModule } from "./auth/auth.module.js";
import { SessionGuard } from "./auth/session.guard.js";
import { ApiErrorFilter } from "./common/api-error.filter.js";
import { JsonBodyInterceptor } from "./common/json-body.interceptor.js";
import { CertificatesModule } from "./certificates/certificates.module.js";
import { EngagementModule } from "./engagement/engagement.module.js";
import { PathsModule } from "./paths/paths.module.js";
import { ReportsModule } from "./reports/reports.module.js";
import { SettingsModule } from "./settings/settings.module.js";
import { AssignmentsModule } from "./assignments/assignments.module.js";
import { AuthoringModule } from "./authoring/authoring.module.js";
import { GroupsModule } from "./groups/groups.module.js";
import { UsersModule } from "./users/users.module.js";
import { ConfigModule } from "./config/config.module.js";
import { ConsoleModule } from "./console/console.module.js";
import { CoursesModule } from "./courses/courses.module.js";
import { EnrollmentsModule } from "./enrollments/enrollments.module.js";
import { GamificationModule } from "./gamification/gamification.module.js";
import { MeModule } from "./me/me.module.js";
import { ProgressModule } from "./progress/progress.module.js";
import { QuizzesModule } from "./quizzes/quizzes.module.js";
import { HealthController } from "./health/health.controller.js";
import { FilesModule } from "./files/files.module.js";
import { JobsModule } from "./jobs/jobs.module.js";
import { MailModule } from "./mail/mail.module.js";
import { NotifyModule } from "./notify/notify.module.js";
import { PricingController } from "./pricing/pricing.controller.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { SurveysModule } from "./surveys/surveys.module.js";
import { TenantMiddleware } from "./tenancy/tenant.middleware.js";
import { TlsController } from "./tenancy/tls.controller.js";

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    MailModule,
    JobsModule,
    NotifyModule,
    FilesModule,

    LoggerModule.forRoot({
      pinoHttp: {
        /*
         * Silent under test. `logger: false` on the application only silences
         * Nest's own logger — pino-http is middleware and keeps writing a line
         * per request, which buries the assertion that actually failed under a
         * wall of JSON.
         */
        level:
          process.env.NODE_ENV === "test"
            ? "silent"
            : process.env.NODE_ENV === "production"
              ? "info"
              : "debug",
        transport:
          process.env.NODE_ENV === "production" || process.env.NODE_ENV === "test"
            ? undefined
            : { target: "pino-pretty", options: { singleLine: true } },

        /*
         * Redaction, because a request log is the easiest place to
         * accidentally keep a credential forever. The session cookie is the
         * live one; authorization covers anything arriving as a bearer token.
         *
         * Bodies are not logged at all, which is what keeps passwords out —
         * redacting `password` would only work for the field names somebody
         * remembered to list.
         */
        redact: {
          paths: [
            "req.headers.cookie",
            "req.headers.authorization",
            'res.headers["set-cookie"]',
          ],
          remove: true,
        },
      },
    }),

    /*
     * One throttler, overridden per route.
     *
     * Named throttlers all apply at once, so adding a second strict one here
     * would apply that strictness everywhere rather than only to sign-in.
     * Instead the default is generous and the auth routes tighten it with
     * `@Throttle({ default: ... })`.
     *
     * Storage is in-memory, which means the limit is per process. Behind more
     * than one instance that multiplies, and the fix is the Redis storage
     * adapter rather than a lower number here.
     */
    ThrottlerModule.forRoot({
      throttlers: [{ name: "default", ttl: 60_000, limit: 300 }],
    }),

    AuthModule,
    ConsoleModule,
    AuthoringModule,
    CoursesModule,
    ProgressModule,
    EnrollmentsModule,
    QuizzesModule,
    GamificationModule,
    MeModule,
    AssignmentsModule,
    SurveysModule,
    UsersModule,
    GroupsModule,
    PathsModule,
    CertificatesModule,
    EngagementModule,
    ReportsModule,
    SettingsModule,
  ],

  controllers: [HealthController, TlsController, PricingController],

  providers: [
    { provide: APP_FILTER, useClass: ApiErrorFilter },
    { provide: APP_INTERCEPTOR, useClass: JsonBodyInterceptor },

    /*
     * Order matters: the throttler runs first so that a flood is rejected
     * before it costs a session lookup, which is a database round trip.
     */
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    /*
     * Everything except the health check, including the routes marked
     * @Public(). Public means "no session required", not "no tenant": a
     * sign-in page still has to know which organisation it is signing in to.
     *
     * Health is excluded because a load balancer reaches it by IP, which
     * belongs to no organisation — under the middleware it would 404 in
     * exactly the deployments that have more than one tenant.
     */
    consumer
      .apply(TenantMiddleware)
      .exclude(
        { path: "health", method: RequestMethod.ALL },
        { path: "health/ready", method: RequestMethod.GET },
        // The proxy asking whether a name may have a certificate. See TlsController.
        { path: "tls/ask", method: RequestMethod.GET },
        // Signing up happens before the organisation exists. See SignupService.
        { path: "signup", method: RequestMethod.ALL, version: "1" },
        { path: "signup/*path", method: RequestMethod.ALL, version: "1" },
        // The bare domain's sign-in, which belongs to none. See FrontDoorService.
        { path: "front-door/*path", method: RequestMethod.ALL, version: "1" },
        // What the marketing website quotes, asked by its server. See PricingController.
        { path: "pricing", method: RequestMethod.GET, version: "1" },
        // The console, which is CoreLearn's own and no organisation's. See ConsoleAccess.
        { path: "console/*path", method: RequestMethod.ALL, version: "1" },
      )
      .forRoutes({ path: "*path", method: RequestMethod.ALL });
  }
}
