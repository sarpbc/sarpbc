import type { User } from "@sarpbc/types";
import { useState } from "nuxt/app";

export const useUser = () => useState<User | null | undefined>("user");
