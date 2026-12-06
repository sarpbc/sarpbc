import { EntityManager } from "@mikro-orm/postgresql";
import { v4 } from "uuid";
import { Player as PlayerRow } from "./player.entity";
import { Team as TeamRow } from "./team.entity";
import { LockMode } from "@mikro-orm/core";
import { playerColumns, toPlayer } from "./roster.mapper";
import type { Player } from "../../domain/player";
import type { DirectorySearchProps, PlayerQueries, PlayerWriter } from "../../application/ports";
import { directoryQuery } from "./directory-query";

const playerOptions = { populate: ["team", "photos"] as const };

export const PLAYER_NATIONALITY_CODE = "upper(trim(nationality))";

export class MikroPlayerStore implements PlayerQueries, PlayerWriter {
  constructor(
    private readonly em: EntityManager,
    private readonly locking = false,
  ) {}

  async search(options: Partial<DirectorySearchProps>) {
    const { where, page } = directoryQuery(options);

    const rows = await this.em.find(PlayerRow, where, { ...playerOptions, ...page });

    return rows.map(toPlayer);
  }

  async searchAndCount(options: Partial<DirectorySearchProps>) {
    const { where, page } = directoryQuery(options);

    const [rows, count] = await this.em.findAndCount(PlayerRow, where, {
      ...playerOptions,
      ...page,
    });

    return [rows.map(toPlayer), count] satisfies [Player[], number];
  }

  async findById(id: string) {
    const row = this.locking
      ? await this.em.findOne(
          PlayerRow,
          { id },
          { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
        )
      : await this.em.findOne(PlayerRow, { id }, playerOptions);

    if (row && this.locking) {
      await this.em.populate(row, ["team", "photos"], { refresh: true });
    }

    return row ? toPlayer(row) : null;
  }

  async findBySlug(slug: string) {
    const row = await this.em.findOne(PlayerRow, { slug }, playerOptions);

    return row ? toPlayer(row) : null;
  }

  async getRandomPlayer() {
    const rows: { id: string }[] = await this.em
      .getConnection()
      .execute("SELECT id FROM player WHERE merged_into_id IS NULL ORDER BY random() LIMIT 1");

    const first = rows.at(0);

    return first === undefined ? null : await this.findById(first.id);
  }

  async nationalities() {
    const rows: { code: string; players: string }[] = await this.em
      .getConnection()
      .execute(
        `SELECT ${PLAYER_NATIONALITY_CODE} AS code, count(*) AS players FROM player WHERE merged_into_id IS NULL AND ${PLAYER_NATIONALITY_CODE} ~ '^[A-Z]{2}$' GROUP BY 1 ORDER BY 1`,
      );

    return rows.map(({ code, players }) => ({ code, players: Number(players) }));
  }

  async findByNationality(code: string) {
    return await this.findUnmergedWhere(`${PLAYER_NATIONALITY_CODE} = ?`, [code]);
  }

  async bornOnDay(month: number, day: number) {
    return await this.findUnmergedWhere(
      "extract(month from birthday) = ? AND extract(day from birthday) = ?",
      [month, day],
    );
  }

  private async findUnmergedWhere(condition: string, params: readonly (string | number)[]) {
    const ids: { id: string }[] = await this.em
      .getConnection()
      .execute(`SELECT id FROM player WHERE merged_into_id IS NULL AND ${condition}`, [...params]);

    if (ids.length === 0) {
      return [];
    }

    const rows = await this.em.find(
      PlayerRow,
      { id: { $in: ids.map(({ id }) => id) } },
      { orderBy: { name: "asc" }, populate: ["team"] },
    );

    return rows.map(toPlayer);
  }

  async save(model: Player) {
    const row = model.id
      ? await this.em.findOneOrFail(PlayerRow, { id: model.id })
      : new PlayerRow();

    if (!model.id) {
      model.id = v4();
    }

    Object.assign(row, playerColumns(model), {
      mergedInto:
        model.mergedIntoId === null ? null : this.em.getReference(PlayerRow, model.mergedIntoId),
      team: model.team ? this.em.getReference(TeamRow, model.team.id) : null,
    });
    this.em.persist(row);
  }

  async delete(model: Player) {
    this.em.remove(this.em.getReference(PlayerRow, model.id));
  }
}
