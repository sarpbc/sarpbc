import * as bcrypt from "bcrypt";

export const hashPassword = async (password: string) => await bcrypt.hash(password, 10);

export const comparePasswordHash = async (password: string, hash: string) =>
  await bcrypt.compare(password, hash);
