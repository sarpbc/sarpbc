import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { z } from "zod";

const rows = z.tuple([z.object({ version: z.string() })]);

@Injectable()
export class ContentVersionReader {
  constructor(private readonly em: EntityManager) {}

  async current() {
    const [row] = rows.parse(
      await this.em
        .getConnection()
        .execute(
          `select concat_ws('.', count(*), min("id"), max("id")) as "version" from "content_change"`,
        ),
    );

    return row.version;
  }
}
