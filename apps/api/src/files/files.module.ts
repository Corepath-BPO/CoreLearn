import {
  Global,
  Injectable,
  Module,
  type OnApplicationBootstrap,
  Inject,
} from "@nestjs/common";

import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { JobQueue, QUEUES } from "../jobs/job-queue.js";
import { StorageModule } from "../storage/storage.module.js";
import { FilesController } from "./files.controller.js";
import { FilesService } from "./files.service.js";

/** Runs the daily sweep of unused uploads. A no-op when the queue is off. */
@Injectable()
class FilesSweepRunner implements OnApplicationBootstrap {
  constructor(
    private readonly jobs: JobQueue,
    private readonly files: FilesService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.jobs.running) return;
    await this.jobs.work(QUEUES.filesSweep, () => this.files.sweepAll());
    await this.jobs.schedule(
      QUEUES.filesSweep,
      this.env.REMINDERS_CRON,
      this.env.JOBS_TIMEZONE,
    );
  }
}

/**
 * Uploads and downloads.
 *
 * Global so the services that save a file's address — settings, authoring,
 * assignments — can check it without each importing this module.
 */
@Global()
@Module({
  imports: [StorageModule],
  controllers: [FilesController],
  providers: [FilesService, FilesSweepRunner],
  exports: [FilesService],
})
export class FilesModule {}
