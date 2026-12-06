import { EntityManager } from "@mikro-orm/postgresql";
import { User as Account } from "../../domain/user";
import type { UserListQuery, UserQueries, UserWriter } from "../../application/ports/user-store";
import { User } from "./user.entity";

const toAccount = (record: User) =>
  Object.assign(new Account(record.email, record.userName, record.avatarUrl), {
    createdAt: record.createdAt,
    id: record.id,
    role: record.role,
  });

export class MikroUserStore implements UserQueries, UserWriter {
  constructor(private readonly em: EntityManager) {}

  async list({ search, limit, offset }: UserListQuery) {
    const [records, total] = await this.em.findAndCount(
      User,
      search !== undefined && search !== ""
        ? { $or: [{ email: { $ilike: `%${search}%` } }, { userName: { $ilike: `%${search}%` } }] }
        : {},
      { limit, offset, orderBy: { createdAt: "desc", id: "asc" } },
    );

    return { total, users: records.map(toAccount) };
  }

  async findById(id: string) {
    const record = await this.em.findOne(User, { id });

    return record ? toAccount(record) : null;
  }

  async existsByUserName(userName: string, excludeUserId: string) {
    return (await this.em.count(User, { id: { $ne: excludeUserId }, userName })) > 0;
  }

  async save(account: Account) {
    const record = await this.em.findOneOrFail(User, { id: account.id });
    record.userName = account.userName;
    record.role = account.role;
    await this.em.persist(record).flush();
  }
}
