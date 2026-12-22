import { Migration } from "@mikro-orm/migrations";

export class Migration20261222110000_zenSlug extends Migration {
  override name = "Migration20261222110000_zenSlug";

  override up() {
    this.addSql(`update "player" set "slug" = 'zen' where "slug" = 'zen-aidan-hui';`);
  }

  override down() {
    this.addSql(`update "player" set "slug" = 'zen-aidan-hui' where "slug" = 'zen';`);
  }
}
