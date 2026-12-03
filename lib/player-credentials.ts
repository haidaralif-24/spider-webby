import { z } from "zod";

export const usernameSchema = z.string().trim().toLowerCase().regex(/^webby-[a-f0-9]{10}$/);
export const passwordSchema = z.string().min(8).max(72).refine((value) => new TextEncoder().encode(value).length <= 72);

export function playerEmail(username: string) {
  return `${username}@spiderweb.invalid`;
}
