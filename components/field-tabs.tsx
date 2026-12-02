import id from "@/messages/id.json";
import type { FieldSlug } from "@/lib/content";
import { FIELD_THEME } from "@/lib/field-theme";

export function FieldTabs({
  field,
  active,
}: {
  field: FieldSlug;
  active: "experiment" | "trivia";
}) {
  return (
    <nav
      aria-label={id.fieldPage.tabsLabel}
      className="mx-auto w-full max-w-5xl px-4 sm:px-6"
    >
      <ul className="inline-flex items-center gap-1 rounded-full border-[3px] border-deep-charcoal bg-cloud-white p-1">
        <li>
          <a
            href={active === "experiment" ? "#eksperimen" : `/${field}#eksperimen`}
            aria-current={active === "experiment" ? "location" : undefined}
            data-page-wipe={active === "trivia" ? "backward" : undefined}
            data-page-wipe-tint={FIELD_THEME[field].tint}
            className="pill-nav__item px-4 text-sm"
          >
            <span>{id.tabs.eksperimen}</span>
          </a>
        </li>
        <li>
          <a
            href={`/trivia?bidang=${field}`}
            aria-current={active === "trivia" ? "page" : undefined}
            data-page-wipe={active === "experiment" ? "forward" : undefined}
            data-page-wipe-tint={FIELD_THEME[field].tint}
            className="pill-nav__item px-4 text-sm"
          >
            <span>{id.tabs.trivia}</span>
          </a>
        </li>
      </ul>
    </nav>
  );
}
