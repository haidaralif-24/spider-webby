import Link from "next/link";
import type { ComponentProps } from "react";

export function AdminBackLink({
  href,
  children,
  onNavigate,
}: Pick<ComponentProps<typeof Link>, "href" | "children" | "onNavigate">) {
  return (
    <Link
      href={href}
      onNavigate={onNavigate}
      className="btn-playful inline-flex min-h-touch items-center gap-2 rounded-xl border-2 border-deep-charcoal bg-cloud-white px-3 text-sm font-bold text-deep-charcoal"
    >
      <span aria-hidden="true">←</span>
      {children}
    </Link>
  );
}
