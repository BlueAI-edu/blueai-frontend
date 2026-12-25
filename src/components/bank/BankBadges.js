import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/**
 * Trust badges for a bank question version (QB-03 design §9). QB-08 reuses this.
 *
 * Each badge is shown only because the server sent it: the component never
 * infers one badge from another ("Expert reviewed" never implies "Trialled",
 * and "BlueAI verified" only appears when the server derived it from all three
 * facts for the same version). Tooltips carry the server's evidence text
 * (reviewer name and date, checker version, trial size).
 *
 * `badges` may be full objects ({key, label, tooltip}) or just keys (as in
 * import-report summaries); keys get their standard label and no tooltip.
 */

export const BADGE_STYLES = {
  checked: 'border-slate-300 bg-slate-50 text-slate-700',
  ai_checked: 'border-slate-300 bg-slate-50 text-slate-700',
  expert_reviewed: 'border-blue-300 bg-blue-50 text-blue-800',
  trialled: 'border-teal-300 bg-teal-50 text-teal-800',
  calibrated: 'border-indigo-300 bg-indigo-50 text-indigo-800',
  calibration_stale: 'border-dashed border-indigo-300 bg-white text-indigo-700',
  verified: 'border-green-400 bg-green-50 text-green-800',
};

export const BADGE_LABELS = {
  checked: 'Checked',
  ai_checked: 'AI-generated, checked',
  expert_reviewed: 'Expert reviewed',
  trialled: 'Trialled',
  calibrated: 'Calibrated',
  calibration_stale: 'Calibrated with an earlier marker',
  verified: 'Verified',
};

const WORKFLOW_LABELS = {
  draft: 'Draft',
  needs_revision: 'Needs revision',
  rejected: 'Rejected',
  archived: 'Archived',
  superseded: 'Superseded',
};

const WORKFLOW_STYLES = {
  draft: 'border-gray-300 bg-white text-gray-600',
  needs_revision: 'border-amber-300 bg-amber-50 text-amber-800',
  rejected: 'border-red-300 bg-red-50 text-red-700',
  archived: 'border-gray-300 bg-gray-100 text-gray-600',
  superseded: 'border-gray-300 bg-gray-100 text-gray-600',
};

const normalise = (b) => (typeof b === 'string' ? { key: b, label: BADGE_LABELS[b] || b, tooltip: null } : b);

function Chip({ className, tooltip, children, testId }) {
  const chip = (
    <Badge variant="outline" className={cn('font-medium', className)} data-testid={testId}>
      {children}
    </Badge>
  );
  if (!tooltip) return chip;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} aria-label={`${children}: ${tooltip}`} className="inline-flex">
          {chip}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{tooltip}</TooltipContent>
    </Tooltip>
  );
}

export function BankBadges({ badges = [], workflow = null, workflowLabel: serverLabel = null, pilotLabel = null, className }) {
  const items = (badges || []).map(normalise);
  // QB-11: the server's label can be more specific ("Needs revision (calibration)"); it is used when it is given.
  const workflowLabel = WORKFLOW_LABELS[workflow] ? (serverLabel || WORKFLOW_LABELS[workflow]) : null;
  if (!items.length && !workflowLabel && !pilotLabel) {
    return <span className="text-xs text-gray-400" data-testid="bank-badges-none">No trust badges</span>;
  }
  return (
    <TooltipProvider delayDuration={150}>
      <div className={cn('flex flex-wrap items-center gap-1.5', className)} data-testid="bank-badges">
        {items.map((b) => (
          <Chip key={b.key} className={BADGE_STYLES[b.key]} tooltip={b.tooltip} testId={`bank-badge-${b.key}`}>
            {b.label}
          </Chip>
        ))}
        {workflowLabel && (
          <Chip className={WORKFLOW_STYLES[workflow]} testId={`bank-workflow-${workflow}`}>
            {workflowLabel}
          </Chip>
        )}
        {pilotLabel && (
          <Chip
            className="border-dashed border-amber-400 bg-amber-50 text-amber-800"
            tooltip="Shown in a supervised pilot. It has not been trialled with students or calibrated yet."
            testId="bank-pilot-label"
          >
            {pilotLabel}
          </Chip>
        )}
      </div>
    </TooltipProvider>
  );
}

export default BankBadges;
