import { FOLLOW_UP_LABELS, STAGE_LABELS, type ClientStageValue, type FollowUpState } from "@/lib/sales/clients";

// The unit and offer badges' shapes (state-badge.tsx): filled for a sale, brass for what is open, a
// ring for what is over. A ring, not a border, so every badge is the same height.
const pill = "inline-flex shrink-0 items-center justify-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";
const STAGE_STYLE: Record<ClientStageValue, string> = {
  NEW: "bg-brass-soft text-brass-dark",
  CONTACTED: "bg-divider text-body",
  NEGOTIATING: "bg-brass-soft text-brass-dark ring-1 ring-brass/40",
  WON: "bg-brand text-white",
  LOST: "text-muted ring-1 ring-inset ring-line-strong",
};

/** A client's stage: جديد, اتكلمنا, بنتفاوض, اشترى or مكمّلش. */
export function StageBadge({ stage, className = "" }: { stage: ClientStageValue; className?: string }) {
  return <span className={`${pill} ${STAGE_STYLE[stage]} ${className}`}>{STAGE_LABELS[stage]}</span>;
}

const FOLLOW_UP_STYLE: Record<Exclude<FollowUpState, "LATER">, string> = {
  OVERDUE: "text-red-700 ring-1 ring-inset ring-red-700/40 dark:text-red-300 dark:ring-red-300/40",
  // The green is too dark to read as text on the dark theme, so there it fills the badge.
  TODAY: "bg-brand/10 text-brand dark:bg-brand dark:text-white",
};

/** A follow-up due today, or one whose time has passed. */
export function FollowUpBadge({ state, className = "" }: { state: Exclude<FollowUpState, "LATER">; className?: string }) {
  return <span className={`${pill} ${FOLLOW_UP_STYLE[state]} ${className}`}>{FOLLOW_UP_LABELS[state]}</span>;
}
