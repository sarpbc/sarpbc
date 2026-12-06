import type { User } from "../../domain/user";

export interface UserListQuery {
  search?: string;
  limit: number;
  offset: number;
}

export interface UserQueries {
  list: (query: UserListQuery) => Promise<{ users: User[]; total: number }>;
  findById: (id: string) => Promise<User | null>;
}

export interface UserWriter {
  findById: (id: string) => Promise<User | null>;
  existsByUserName: (userName: string, excludeUserId: string) => Promise<boolean>;
  save: (user: User) => Promise<void>;
}

export interface UserTransaction {
  run: <T>(work: (scope: { users: UserWriter }) => Promise<T>) => Promise<T>;
}
