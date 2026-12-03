import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";
import { requireEnv } from "@/lib/env";
import { passwordSchema, playerEmail } from "@/lib/player-credentials";
import { createAdminClient } from "@/lib/supabase/admin";

const registration = z.object({ password: passwordSchema });

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json(null, { status: 415 });
  }
  const parsed = registration.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json(null, { status: 400 });

  const ip = process.env.VERCEL === "1"
    ? request.headers.get("x-vercel-forwarded-for")?.trim()
    : "127.0.0.1";
  if (!ip || !isIP(ip)) return Response.json(null, { status: 503 });

  const key = createHmac("sha256", requireEnv("SUPABASE_SERVICE_ROLE_KEY")).update(ip).digest("hex");
  const admin = createAdminClient();
  const limit = await admin.rpc("reserve_player_signup", { network_key: key });
  if (limit.error) return Response.json(null, { status: 503 });
  if (limit.data !== true) return Response.json(null, { status: 429 });

  const username = `webby-${randomBytes(5).toString("hex")}`;
  const { error } = await admin.auth.admin.createUser({
    email: playerEmail(username),
    password: parsed.data.password,
    email_confirm: true,
    app_metadata: { spiderweb_player: true, username },
  });
  return error
    ? Response.json(null, { status: 503 })
    : Response.json({ username }, { status: 201 });
}
