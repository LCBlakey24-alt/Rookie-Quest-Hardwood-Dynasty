/** Compact companion mark derived from the crown and basketball brand motif. */
export function DynastyBrand({ compact = false }: { compact?: boolean }) {
  return <span className={`dynasty-brand${compact ? ' dynasty-brand-compact' : ''}`}>
    <img src={`${import.meta.env.BASE_URL}branding/hardwood-dynasty/crown-ball.svg`} alt="" />
    <span className="dynasty-wordmark"><span>HARDWOOD</span><span>DYNASTY</span></span>
  </span>;
}
