import type { Metadata } from "next";
import Link from "next/link";
import { deletePlayer, signOutPlayer } from "@/app/(site)/profil/actions";
import { PlayerSignIn } from "@/components/player-sign-in";
import { getPlayer } from "@/lib/supabase/player";
import id from "@/messages/id.json";

const copy = id.playerAccount;
const xpPerLevel = 100;
export const metadata: Metadata = { title: copy.title, robots: { index: false, follow: false } };

export default async function ProfilePage({ searchParams }: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [player, params] = await Promise.all([getPlayer(), searchParams]);
  const error = params.error === "delete" ? copy.deleteFailed : params.error === "sign-out" ? copy.signOutFailed : null;

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-12 text-deep-charcoal sm:px-6">
      <Link href="/trivia" className="inline-flex min-h-touch items-center gap-2 font-bold underline">
        <span aria-hidden="true">←</span> {copy.back}
      </Link>
      <h1 className="mt-4 font-display text-4xl font-extrabold">{copy.title}</h1>
      {error && <p className="mt-3 font-bold" role="alert">{error}</p>}
      {player ? (
        <PlayerProfile player={player} />
      ) : (
        <>
          <p className="mt-3">{copy.intro}</p>
          <p className="mt-2">{copy.browserAccess}</p>
          <PlayerSignIn />
        </>
      )}
    </section>
  );
}

async function PlayerProfile({ player }: { player: NonNullable<Awaited<ReturnType<typeof getPlayer>>> }) {
  const { data: totals, error } = await player.client.rpc("player_reward_totals")
    .single<{ completed_count: number; total_xp: number; points_balance: number }>();
  const username: unknown = player.user.app_metadata.username;
  const level = 1 + Math.floor((totals?.total_xp ?? 0) / xpPerLevel);

  return (
    <>
      {typeof username === "string" && (
        <p className="mt-3">{copy.username} <strong>{username}</strong></p>
      )}
      {error || !totals ? (
        <p className="mt-5" role="alert">{copy.loadFailed}</p>
      ) : (
        <dl className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border-2 border-deep-charcoal bg-lab-mist p-4">
            <dt>{copy.completed}</dt><dd className="text-2xl font-extrabold">{totals.completed_count}</dd>
          </div>
          <div className="rounded-2xl border-2 border-deep-charcoal bg-discovery-yellow p-4">
            <dt>{copy.points}</dt><dd className="text-2xl font-extrabold">{totals.points_balance}</dd>
          </div>
          <div className="col-span-2 rounded-2xl border-2 border-deep-charcoal bg-cloud-white p-4">
            <dt>{copy.level}</dt>
            <dd className="text-2xl font-extrabold">{level}</dd>
            <dt className="mt-2">{copy.xp}</dt>
            <dd>{totals.total_xp}</dd>
            <dt>{copy.nextLevel}</dt>
            <dd>{copy.xpProgress.replace("{done}", String(totals.total_xp % xpPerLevel)).replace("{total}", String(xpPerLevel))}</dd>
          </div>
        </dl>
      )}
      <p className="mt-4">{copy.pointsLater}</p>
      <details className="mt-5 rounded-xl border border-deep-charcoal px-4">
        <summary className="min-h-touch cursor-pointer py-3 font-bold">{copy.manage}</summary>
        <p className="mt-1">{copy.browserAccess}</p>
        <form action={signOutPlayer} className="mt-2">
          <button type="submit" className="min-h-touch font-bold underline">{copy.signOut}</button>
        </form>
        <details className="mb-2 border-t border-web-gray">
          <summary className="min-h-touch cursor-pointer py-3 font-bold">{copy.delete}</summary>
          <p>{copy.deleteHint}</p>
          <form action={deletePlayer}>
            <button type="submit" className="min-h-touch font-bold underline">{copy.deleteConfirm}</button>
          </form>
        </details>
      </details>
    </>
  );
}
