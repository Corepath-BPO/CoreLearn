import { Global, Module } from "@nestjs/common";

import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { MemoryObjectStore, OBJECT_STORE, type ObjectStore } from "./object-store.js";
import { S3ObjectStore } from "./s3.object-store.js";

/** The one object store this process uses, chosen by STORAGE_DRIVER. */
@Global()
@Module({
  providers: [
    {
      provide: OBJECT_STORE,
      inject: [ENV],
      useFactory: (env: Env): ObjectStore => {
        switch (env.STORAGE_DRIVER) {
          case "s3":
            return new S3ObjectStore(
              {
                endpoint: env.STORAGE_ENDPOINT,
                region: env.STORAGE_REGION,
                bucket: env.STORAGE_BUCKET,
                accessKeyId: env.STORAGE_ACCESS_KEY_ID,
                secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
                forcePathStyle: false,
              },
              "s3",
            );
          case "local":
            // docker-compose's S3Mock: any credentials, one bucket, paths only.
            return new S3ObjectStore(
              {
                endpoint: env.LOCAL_STORAGE_URL,
                region: "us-east-1",
                bucket: "corelearn",
                accessKeyId: "local",
                secretAccessKey: "local",
                forcePathStyle: true,
              },
              "local",
            );
          case "memory":
            return new MemoryObjectStore();
        }
      },
    },
  ],
  exports: [OBJECT_STORE],
})
export class StorageModule {}
