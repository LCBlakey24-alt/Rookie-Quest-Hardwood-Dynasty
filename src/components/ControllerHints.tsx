export function ControllerHints({ back = false, primary }: { back?: boolean; primary?: string }) {
  return <span className="hd-controller-hints" aria-hidden="true">
    <span><i className="hd-pad-face hd-pad-confirm" />Select</span>
    {back && <span><i className="hd-pad-face hd-pad-back" />Back</span>}
    {primary && <span><i className="hd-pad-face hd-pad-north" />{primary}</span>}
  </span>;
}

/** Persistent button prompts for the career and match screens, shown only while a pad is in use.
 *  Each prompt hides itself (in CSS) on a screen where its button has nothing to do. */
export function ControllerPromptBar({ primary = 'Continue' }: { primary?: string }) {
  return <div className="hd-prompt-bar" aria-hidden="true">
    <span><i className="hd-pad-face hd-pad-confirm" />Select</span>
    <span data-prompt="back"><i className="hd-pad-face hd-pad-back" />Back</span>
    <span data-prompt="primary"><i className="hd-pad-face hd-pad-north" />{primary}</span>
    <span data-prompt="menu"><i className="hd-pad-shoulder" data-pad="lb" />Menu</span>
    <span><i className="hd-pad-shoulder" data-pad="rb" />Actions</span>
    <span data-prompt="pages"><i className="hd-pad-shoulder" data-pad="lt" /><i className="hd-pad-shoulder" data-pad="rt" />Pages</span>
    <span data-prompt="settings"><i className="hd-pad-shoulder" data-pad="menu" />Settings</span>
    <span><i className="hd-pad-shoulder" data-pad="rs" />Scroll</span>
  </div>;
}
