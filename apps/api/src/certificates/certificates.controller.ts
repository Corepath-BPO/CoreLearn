import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import {
  CertificateListParamsSchema,
  SaveCertificateTemplateRequestSchema,
  type Certificate,
  type CertificateTemplateSummary,
  type SaveCertificateTemplateRequest,
  type CertificateListParams,
  type CertificateRow,
  type CertificateVerification,
  type Paginated,
} from "@corelearn/contracts";

import { Public, RequirePermission } from "../auth/auth.decorators.js";
import { zodBody, zodQuery } from "../common/zod.pipe.js";
import { CertificatesService } from "./certificates.service.js";

const CertificateListQuerySchema = CertificateListParamsSchema.extend({
  limit: z.coerce.number().int().positive().max(100).optional(),
});

@Controller({ path: "certificates", version: "1" })
export class CertificatesController {
  constructor(private readonly certificates: CertificatesService) {}

  /** The viewer's own. About them, so no permission. */
  @Get("mine")
  mine(): Promise<Certificate[]> {
    return this.certificates.mine();
  }

  /**
   * Public, because checking a certificate is something a prospective
   * employer does — they have a code off a document and nothing else.
   */
  @Public()
  @Get("verify/:code")
  verify(@Param("code") code: string): Promise<CertificateVerification> {
    return this.certificates.verify(code);
  }

  @RequirePermission("certificate:manage", "report:view")
  @Get()
  list(
    @Query(zodQuery(CertificateListQuerySchema)) params: CertificateListParams,
  ): Promise<Paginated<CertificateRow>> {
    return this.certificates.list(params);
  }

  /*
   * Templates, declared before `:certificateId` so "templates" is not read as
   * a certificate's id. Readable by whoever builds courses and paths, because
   * that is where one is chosen.
   */
  @RequirePermission("certificate:manage", "course:create", "course:edit", "path:manage")
  @Get("templates")
  templates(): Promise<CertificateTemplateSummary[]> {
    return this.certificates.templates();
  }

  @RequirePermission("certificate:manage")
  @Post("templates")
  createTemplate(
    @Body(zodBody(SaveCertificateTemplateRequestSchema))
    body: SaveCertificateTemplateRequest,
  ): Promise<CertificateTemplateSummary> {
    return this.certificates.createTemplate(body);
  }

  @RequirePermission("certificate:manage")
  @Patch("templates/:templateId")
  @HttpCode(HttpStatus.OK)
  updateTemplate(
    @Param("templateId") templateId: string,
    @Body(zodBody(SaveCertificateTemplateRequestSchema))
    body: SaveCertificateTemplateRequest,
  ): Promise<CertificateTemplateSummary> {
    return this.certificates.updateTemplate(templateId, body);
  }

  @Get(":certificateId")
  get(@Param("certificateId") certificateId: string): Promise<Certificate> {
    return this.certificates.get(certificateId);
  }

  /** No undo. A revoked certificate stops verifying, which is the point. */
  @RequirePermission("certificate:manage")
  @Delete(":certificateId")
  @HttpCode(HttpStatus.NO_CONTENT)
  revoke(@Param("certificateId") certificateId: string): Promise<void> {
    return this.certificates.revoke(certificateId);
  }
}
