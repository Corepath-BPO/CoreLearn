import { Controller, Get, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import {
  ReportRangeSchema,
  type AdminDashboard,
  type ExportableReport,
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

  /*
   * The same reports as files. Refused without `report:export`, and refused
   * with FEATURE_OFF when the organisation's plan has no export: the button
   * being hidden is not what stops it. DECISIONS 316.
   */

  @RequirePermission("report:export")
  @Get("course-completion/export")
  exportCourseCompletion(
    @Query(zodQuery(RangeQuerySchema)) query: RangeQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.sendCsv("course-completion", query, response);
  }

  @RequirePermission("report:export")
  @Get("learner-progress/export")
  exportLearnerProgress(
    @Query(zodQuery(RangeQuerySchema)) query: RangeQuery,
    @Res() response: Response,
  ): Promise<void> {
    return this.sendCsv("learner-progress", query, response);
  }

  private async sendCsv(
    report: ExportableReport,
    query: RangeQuery,
    response: Response,
  ): Promise<void> {
    const { fileName, body } = await this.reports.exportCsv(report, query.range);
    response.setHeader("Content-Type", "text/csv; charset=utf-8");
    response.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    response.setHeader("Cache-Control", "no-store");
    response.send(body);
  }
}
