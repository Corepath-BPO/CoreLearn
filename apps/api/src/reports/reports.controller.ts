import { Controller, Get, Query } from "@nestjs/common";
import { z } from "zod";
import {
  ReportRangeSchema,
  type AdminDashboard,
  type CourseCompletionRow,
  type LearnerProgressRow,
} from "@corelearn/contracts";

import { RequirePermission } from "../auth/auth.decorators.js";
import { zodQuery } from "../common/zod.pipe.js";
import { ReportsService } from "./reports.service.js";

const RangeQuerySchema = z.object({ range: ReportRangeSchema.default("30d") });
type RangeQuery = z.infer<typeof RangeQuerySchema>;

@Controller({ path: "reports", version: "1" })
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @RequirePermission("report:view")
  @Get("dashboard")
  dashboard(): Promise<AdminDashboard> {
    return this.reports.dashboard();
  }

  @RequirePermission("report:view")
  @Get("course-completion")
  courseCompletion(
    @Query(zodQuery(RangeQuerySchema)) query: RangeQuery,
  ): Promise<CourseCompletionRow[]> {
    return this.reports.courseCompletion(query.range);
  }

  @RequirePermission("report:view")
  @Get("learner-progress")
  learnerProgress(
    @Query(zodQuery(RangeQuerySchema)) query: RangeQuery,
  ): Promise<LearnerProgressRow[]> {
    return this.reports.learnerProgress(query.range);
  }
}
