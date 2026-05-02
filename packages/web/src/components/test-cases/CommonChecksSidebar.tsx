"use client";

/**
 * One-click preset criteria. Each one is just a plain-English string the
 * poster can drop into the classifier — no special handling, the classifier
 * turns it into a typed test case like any other.
 */
const PRESETS: { label: string; text: string }[] = [
  {
    label: "README has setup steps",
    text: "README has a Setup section explaining how to run the project locally",
  },
  {
    label: "README has demo link",
    text: "README contains a link to a deployed demo",
  },
  {
    label: "Repo has LICENSE",
    text: "Repo includes a LICENSE file",
  },
  {
    label: "README explains architecture",
    text: "README explains the project architecture in a dedicated section",
  },
  {
    label: "Site is deployed",
    text: "Deployed site loads and shows the project name",
  },
  {
    label: "Uses TypeScript",
    text: "package.json lists 'typescript' as a dependency",
  },
  {
    label: "Uses Tailwind",
    text: "package.json lists 'tailwindcss' as a dependency",
  },
  {
    label: "Solidity 0.8.x",
    text: "Smart contract source uses Solidity 0.8.x",
  },
];

export function CommonChecksSidebar({
  onPick,
  disabled,
}: {
  onPick: (text: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="border border-neutral-800 bg-neutral-900/20 p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-[10px] tracking-[0.25em] uppercase text-neutral-600">
          // common checks
        </span>
        <span className="text-[10px] text-neutral-700">click to add</span>
      </div>
      <div className="flex flex-col gap-1">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            onClick={() => onPick(p.text)}
            disabled={disabled}
            title={p.text}
            className="text-left text-[11px] px-2 py-1.5 border border-neutral-800 hover:border-green-500 text-neutral-400 hover:text-green-400 hover:bg-green-500/5 transition-all disabled:opacity-40 disabled:cursor-not-allowed truncate"
          >
            + {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
