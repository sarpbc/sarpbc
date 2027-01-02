import type { ContentVersion } from "@sarpbc/types";
import { Controller, Get, Header } from "@nestjs/common";
import { ContentVersionReader } from "./content-version.reader";

@Controller("content-version")
export class ContentVersionController {
  constructor(private readonly versions: ContentVersionReader) {}

  @Get()
  @Header("Cache-Control", "no-store")
  async current() {
    return { version: await this.versions.current() } satisfies ContentVersion;
  }
}
