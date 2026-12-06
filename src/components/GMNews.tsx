import { useRef, useState } from 'react';
import { Newspaper, ShieldCheck } from 'lucide-react';
import type { MediaCase, MediaReply } from '../game/gmMedia';

export function GMNews({ item, available, onVerify, onReply }: {
  item?: MediaCase; available: boolean; onVerify: () => void; onReply: (reply: MediaReply) => void;
}) {
  const [tab, setTab] = useState<'Social post' | 'News article'>('Social post');
  const update = useRef<HTMLParagraphElement>(null);
  if (!item) return <><h3>News</h3><p className="gm-phone-muted">No club stories yet.</p></>;
  const decision = item.decision;

  return <>
    <h3>Club news</h3>
    <p className="gm-phone-muted">Season {item.season} · Week 1 · Wednesday</p>
    <div className="gm-text-filters" role="group" aria-label="Media source">
      {(['Social post', 'News article'] as const).map((source) =>
        <button key={source} type="button" aria-pressed={tab === source} onClick={() => setTab(source)}>{source}</button>)}
    </div>
    {tab === 'Social post' ? <article className="gm-media-card" aria-label="Social post from Baseline Watch">
      <header><strong>Baseline Watch</strong><small> @baselinewatch · Fan account</small></header>
      <p>“Told this was taken on camp day. Missed camp to train somewhere else?”</p>
      <figure>
        <img src={`${import.meta.env.BASE_URL}club-news/late-gym.svg`} width={700} height={290} alt="Cropped illustration of a sports bag outside a gym. No person or date is visible." />
        <figcaption>Reposted image · Original date not shown</figcaption>
      </figure>
      <p className="gm-phone-muted">This post names {item.playerName}. The claim is unverified.</p>
    </article> : <article className="gm-media-card" aria-label="Article from The Courtside Ledger">
      <header><Newspaper size={16} aria-hidden="true" /><strong>The Courtside Ledger</strong></header>
      {decision?.reply === 'correction' ? <>
        <h4>Updated: gym photo predates camp</h4>
        <p>The club supplied the original date. The image does not show where {item.playerName} was on camp day. The missed session is a separate matter.</p>
      </> : <>
        <h4>Missed camp prompts questions after photo circulates</h4>
        <p>A fan post claims {item.playerName} trained elsewhere. The Ledger has not independently established when the photo was taken.</p>
        <p className="gm-phone-muted">No public response from the club.</p>
      </>}
    </article>}
    <div className="gm-media-actions">
      {item.verified && <p className="gm-media-verified" ref={!decision ? update : undefined} tabIndex={-1}>
        <ShieldCheck size={16} aria-hidden="true" /> <span><strong>{item.staffName} checked the original:</strong> the image was taken at the club’s open gym the week before camp. The player did miss camp, but the photo doesn’t show where they were that day.</span>
      </p>}
      {decision ? <p className="gm-media-verified" ref={update} tabIndex={-1} role="status">
        {decision.reply === 'private' ? 'Handled privately. The player appreciated being asked before the club commented.'
          : decision.reply === 'correction' ? 'The Ledger printed the correction. The player was unhappy about being named in the club statement.'
            : 'No public comment or private conversation. No change to trust.'}
        {decision.trust !== 0 ? ` Trust ${decision.trust > 0 ? '+' : ''}${decision.trust}.` : ''}
      </p> : <>
        {!item.verified && <button type="button" className="gm-media-verify" onClick={() => {
          onVerify(); requestAnimationFrame(() => update.current?.focus());
        }}>Ask {item.staffName} to check the original</button>}
        <div className="gm-chat-choices" role="group" aria-label="Decide how to respond">
          {available && <>
            <button type="button" onClick={() => respond('private')}>Speak to {item.playerName} privately</button>
            <button type="button" disabled={!item.verified} onClick={() => respond('correction')}>Ask the club to publish a correction</button>
          </>}
          <button type="button" onClick={() => respond('none')}>Leave it alone</button>
        </div>
      </>}
    </div>
  </>;

  function respond(reply: MediaReply) {
    onReply(reply);
    if (reply === 'correction') setTab('News article');
    requestAnimationFrame(() => update.current?.focus({ preventScroll: false }));
  }
}
