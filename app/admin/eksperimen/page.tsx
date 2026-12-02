import Link from "next/link";
import { AdminBar } from "@/components/admin/admin-bar";
import { ExperimentBatchList } from "@/components/admin/experiment-batch-list";
import { requireAdmin } from "@/lib/auth";
import { listExperiments } from "@/app/admin/eksperimen/queries";
import id from "@/messages/id.json";

/**
 * The experiment list.
 *
 * `requireAdmin()` before any query, every time. The middleware already
 * redirected anyone without the role, but a page that leans on the middleware is
 * one matcher edit away from being public (AGENTS.md §4.2).
 */
export default async function AdminExperimentsPage() {
  await requireAdmin();
  const experiments = await listExperiments();

  return (
    <>
      <AdminBar back={{ href: "/admin", label: id.admin.backToDashboard }} />

      <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="font-display text-3xl font-extrabold text-deep-charcoal">
            {id.admin.expListHeading}
          </h1>
          <Link
            href="/admin/eksperimen/baru"
            className="btn-playful ml-auto inline-flex min-h-touch items-center rounded-2xl border-[3px] border-deep-charcoal bg-science-green px-5 py-2 text-base font-bold text-deep-charcoal"
          >
            + {id.admin.expAdd}
          </Link>
        </div>

        <ExperimentBatchList experiments={experiments} />
      </div>
    </>
  );
}
