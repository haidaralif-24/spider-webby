import type { FieldSlug } from "@/components/field-icon";
import id from "@/messages/id.json";

export function FieldScene({ field }: { field: FieldSlug }) {
  return (
    <svg viewBox="0 0 240 150" role="img" aria-label={id.home.scenes[field]} className="gallery-scene" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      {field === "fisika" && <>
        <path d="M21 121h198" opacity=".35" />
        <path d="M183 24l22-6v100l-22 5z" className="fill-cloud-white" />
        <path d="M80 82l102-42v72L80 92z" className="scene-beam fill-discovery-yellow" stroke="none" opacity=".74" />
        <ellipse className="scene-shadow fill-deep-charcoal" cx="190" cy="78" rx="6" ry="27" />
        <path d="M132 89v30m-9 0h18" />
        <circle cx="132" cy="80" r="12" className="fill-energy-orange" />
        <g className="scene-torch">
          <path d="M39 80h32l13-9v32l-13-9H39z" className="fill-field-fisika" />
          <path d="M42 83v8m29-11v14" />
        </g>
      </>}
      {field === "kimia" && <>
        <path d="M44 125h152" opacity=".35" />
        <path d="M72 31h96l-8 84q-1 8-9 8H90q-8 0-9-8z" className="fill-cloud-white" />
        <path d="M77 64q18-7 42 0t45 0l-5 50q-1 7-9 7H91q-7 0-8-7z" className="fill-field-fisika" stroke="none" opacity=".65" />
        <path d="M147 46h10m-11 14h10m-12 15h10" />
        <g className="scene-cube"><path d="M109 83l12-5 13 5v14l-13 6-12-6z" className="fill-cloud-white" /><path d="M109 83l12 6 13-6m-13 6v14" /></g>
        {[[92,76],[104,104],[131,69],[143,94],[123,111],[147,108],[115,86],[134,101]].map(([x,y]) => <circle key={x} className="scene-grain fill-cloud-white" cx={x} cy={y} r="2.6" strokeWidth="1.4" />)}
      </>}
      {field === "biologi" && <>
        <path d="M46 92q36-8 73 0t75 0v21q-35 12-71 6t-77-4z" className="fill-energy-orange" />
        <path className="scene-root" d="M120 96q8 12 0 22l4 9m-1-19-9 5" />
        <ellipse cx="119" cy="93" rx="9" ry="6" transform="rotate(-24 119 93)" className="fill-science-green" />
        <g className="scene-shoot">
          <path d="M119 92q6-24 1-43" />
          <path d="M121 67Q93 70 87 45q25-4 34 22zm0-8q2-29 33-31-1 26-33 31z" className="fill-science-green" />
          <path d="m98 52 20 13m7-11 18-17" strokeWidth="2" />
        </g>
      </>}
    </svg>
  );
}
