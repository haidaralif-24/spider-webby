"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { importGuestProgress } from "@/app/(site)/profil/actions";
import { passwordSchema, playerEmail, usernameSchema } from "@/lib/player-credentials";
import { playerCookieName } from "@/lib/supabase/player-session";
import { completedQuestions, readProgress } from "@/lib/trivia-progress";
import id from "@/messages/id.json";

const copy = id.playerAccount;

export function PlayerSignIn() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [registering, setRegistering] = useState(false);
  const [username, setUsername] = useState("");
  const [pending, startTransition] = useTransition();

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const password = passwordSchema.safeParse(new FormData(event.currentTarget).get("password"));
    if (!password.success) {
      setError(copy.passwordHint);
      return;
    }
    startTransition(async () => {
      try {
        let loginName = usernameSchema.safeParse(username);
        if (registering) {
          const response = await fetch("/api/player-account", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password: password.data }),
          });
          if (!response.ok) {
            setError(response.status === 429 ? copy.rateLimit : copy.signInFailed);
            return;
          }
          loginName = usernameSchema.safeParse((await response.json()).username);
          if (loginName.success) {
            setUsername(loginName.data);
            setRegistering(false);
          }
        }
        if (!loginName.success) {
          setError(copy.signInFailed);
          return;
        }
        const client = createBrowserClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          { cookieOptions: { name: playerCookieName, secure: location.protocol === "https:" } },
        );
        const { error } = await client.auth.signInWithPassword({
          email: playerEmail(loginName.data),
          password: password.data,
        });
        if (error) {
          setError(error.status === 429 ? copy.rateLimit : copy.signInFailed);
          return;
        }
        if (!await importGuestProgress([...completedQuestions(readProgress())])) {
          setError(copy.importFailed);
          return;
        }
        router.refresh();
      } catch {
        setError(copy.signInFailed);
      }
    });
  }

  return (
    <form className="mt-5 space-y-3" onSubmit={signIn}>
      {!registering && (
        <label className="grid gap-1 font-bold">
          {copy.username}
          <input
            autoComplete="username" name="username" required value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="min-h-touch rounded-xl border-2 border-web-gray px-3"
          />
        </label>
      )}
      <label className="grid gap-1 font-bold">
        {copy.password}
        <input
          name="password" type="password" required minLength={8} maxLength={72}
          autoComplete={registering ? "new-password" : "current-password"}
          className="min-h-touch rounded-xl border-2 border-web-gray px-3"
        />
      </label>
      {registering && <p className="text-sm">{copy.passwordHint}</p>}
      <button
        type="submit"
        className="btn-playful mt-5 min-h-touch rounded-xl border-2 border-deep-charcoal bg-science-green px-5 py-2 font-bold disabled:opacity-60"
        disabled={pending}
      >
        {pending ? id.common.loading : registering ? copy.create : copy.signIn}
      </button>
      <button
        type="button" disabled={pending} className="ml-3 min-h-touch font-bold underline"
        onClick={() => { setError(""); setRegistering(!registering); }}
      >
        {registering ? copy.signIn : copy.create}
      </button>
      {error && <p className="mt-3 font-bold" role="alert">{error}</p>}
    </form>
  );
}
