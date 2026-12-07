export function ControllerHints({ back = false }: { back?: boolean }) {
  return <span className="hd-controller-hints" aria-hidden="true">
    <span><i className="hd-pad-face hd-pad-confirm" />Select</span>
    {back && <span><i className="hd-pad-face hd-pad-back" />Back</span>}
  </span>;
}
