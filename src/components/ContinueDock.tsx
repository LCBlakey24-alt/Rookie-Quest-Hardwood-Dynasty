import { ChevronRight } from 'lucide-react';

export type ContinueAction = { label: string; detail?: string; disabled?: boolean; onPress: () => void };

/** The career's one Continue control, fixed in the bottom corner of every GM page.
 *  It carries the controller's main action (Y / Triangle, or Space on a keyboard). */
export function ContinueDock({ action }: { action: ContinueAction | null }) {
  if (!action) return null;
  return <div className="gm-continue-dock">
    {action.detail && <p id="gm-continue-detail" className="gm-continue-detail"><span>Continue</span>{action.detail}</p>}
    <button type="button" className="primary-action gm-continue" data-controller-primary="continue" data-dpad-skip
      aria-describedby={action.detail ? 'gm-continue-detail' : undefined} disabled={action.disabled} onClick={action.onPress}>
      {action.label}<ChevronRight size={20} aria-hidden="true" />
    </button>
  </div>;
}
