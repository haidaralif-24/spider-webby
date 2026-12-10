import { FieldChooser } from "@/components/field-chooser";
import { HeroSection } from "@/components/hero-section";

/**
 * Home.
 *
 * The hero and field chooser share the header and footer from the site layout.
 *
 * Copy rules for anything added here (AGENTS.md §3): short sentences, one idea
 * each, Indonesian at SD level, no walls of text.
 */
export default function HomePage() {
  return (
    <>
      <HeroSection />
      <div className="bg-lab-mist">
        <FieldChooser />
      </div>
    </>
  );
}
