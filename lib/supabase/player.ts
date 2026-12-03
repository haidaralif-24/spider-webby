import { cookies } from "next/headers";
import { hasPlayerCookie } from "@/lib/supabase/player-session";
import { createClient } from "@/lib/supabase/server";

export async function getPlayer() {
  if (!hasPlayerCookie((await cookies()).getAll())) return null;
  const client = await createClient("player");
  const { data } = await client.auth.getUser();
  const user = data.user;
  return user?.app_metadata.spiderweb_player === true && user.app_metadata.role !== "admin"
    ? { user, client }
    : null;
}
