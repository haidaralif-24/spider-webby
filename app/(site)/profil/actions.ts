"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPlayer } from "@/lib/supabase/player";
import { hasPlayerCookie } from "@/lib/supabase/player-session";

const idSchema = z.uuid();

export async function importGuestProgress(input: unknown): Promise<boolean> {
  const parsed = z.array(z.string().max(64)).max(1000).safeParse(input);
  if (!parsed.success) return false;
  const player = await getPlayer();
  if (!player) return false;
  const questionIds = parsed.data.filter((id) => idSchema.safeParse(id).success);
  if (questionIds.length === 0) return true;
  const { error } = await player.client.rpc("import_guest_trivia", { question_ids: questionIds });
  return !error;
}

export async function signOutPlayer() {
  const player = await getPlayer();
  if (player) {
    const { error } = await player.client.auth.signOut({ scope: "local" });
    if (error) redirect("/profil?error=sign-out");
  }
  await clearPlayerCookies();
  redirect("/trivia");
}

export async function deletePlayer() {
  const player = await getPlayer();
  if (!player) redirect("/profil");

  const { error } = await createAdminClient().auth.admin.deleteUser(player.user.id);
  if (error) redirect("/profil?error=delete");
  await clearPlayerCookies();
  redirect("/trivia");
}

async function clearPlayerCookies() {
  const store = await cookies();
  for (const cookie of store.getAll()) {
    if (hasPlayerCookie([cookie])) store.delete(cookie.name);
  }
}
