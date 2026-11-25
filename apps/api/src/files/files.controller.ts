import { Controller, Get, Param, Post, Query, Req, Res } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { type Request, type Response } from "express";
import {
  UploadFileParamsSchema,
  type StoredFile,
  type UploadFileParams,
} from "@corelearn/contracts";

import { Public } from "../auth/auth.decorators.js";
import { zodQuery } from "../common/zod.pipe.js";
import { FilesService } from "./files.service.js";

@Controller({ path: "files", version: "1" })
export class FilesController {
  constructor(private readonly files: FilesService) {}

  /**
   * One file, as `multipart/form-data` with the part named `file`.
   *
   * What it is for goes in the query rather than the form, so it is known
   * before the first byte of the file is: the limits are decided, and a
   * refusal made, without reading anything.
   *
   * Permissions depend on the purpose, so they are checked in the service.
   */
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post()
  upload(
    @Req() request: Request,
    @Query(zodQuery(UploadFileParamsSchema)) params: UploadFileParams,
  ): Promise<StoredFile> {
    return this.files.upload(request, params);
  }

  /** A file's name, type and size. Signed in, unlike the file itself. */
  @Get(":fileId/details")
  details(@Param("fileId") fileId: string): Promise<StoredFile> {
    return this.files.details(fileId);
  }

  /** Public, because a logo is drawn before anybody signs in; see the service. */
  @Public()
  @Get(":fileId")
  download(
    @Param("fileId") fileId: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    return this.files.download(fileId, request, response);
  }
}
