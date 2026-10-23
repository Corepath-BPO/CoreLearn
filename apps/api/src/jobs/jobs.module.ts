import { Global, Module } from "@nestjs/common";

import { JobQueue } from "./job-queue.js";

/**
 * The job queue, available everywhere — anything that sends email enqueues
 * through it. What runs on the queue is registered by the notify module,
 * which owns the work; this owns only the connection.
 */
@Global()
@Module({
  providers: [JobQueue],
  exports: [JobQueue],
})
export class JobsModule {}
