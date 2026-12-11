import { useState } from 'react';
import { bankAppearance, headshotCount, originalHeadshots } from '../game/careerPortraits';
import type { Team } from '../types/basketball';
import { PlayerPortrait } from './PlayerPortrait';

const pageSize = 6;
const lastPage = Math.floor((headshotCount-1)/pageSize);
export function HeadshotGallery({ face, choose, team }: { face: number; choose: (face: number) => void; team: Team }) {
  const [page, setPage] = useState(Math.floor(face/pageSize));
  const [entry, setEntry] = useState('');
  const target = Number(entry);
  const valid = /^\d+$/.test(entry) && target >= 1 && target <= headshotCount;
  function jump() {
    if (!valid) return;
    setPage(Math.floor((target-1)/pageSize)); choose(target-1); setEntry('');
  }
  return <div className="headshot-studio"><fieldset className="solo-faces"><legend>Headshot studio · {headshotCount.toLocaleString()} portraits</legend>
    {Array.from({ length: Math.min(pageSize, headshotCount-page*pageSize) }, (_, offset) => {
      const index = page*pageSize + offset;
      return <button type="button" key={index} aria-label={'Headshot '+(index+1)} aria-pressed={face === index} onClick={() => choose(index)}>
        {index < originalHeadshots ? <img src={import.meta.env.BASE_URL+'art/portraits/rookies/compact/'+(index+1)+'.webp'} alt=""/> :
          <PlayerPortrait player={{ id: 'bank-'+index, name: '', appearance: bankAppearance(index) }} team={team} compact decorative/>}
        <small>{(index+1).toLocaleString()}</small>
      </button>;
    })}</fieldset>
    <div className="headshot-pager"><button type="button" disabled={!page} onClick={() => setPage(page-1)}>Previous six</button>
      <button type="button" disabled={page === lastPage} onClick={() => setPage(page+1)}>Next six</button>
      <button type="button" onClick={() => setPage((page + 1 + Math.floor(Math.random()*lastPage)) % (lastPage+1))}>Shuffle</button></div>
    <div className="headshot-lookup"><label>Portrait number<input type="text" inputMode="numeric" placeholder="1 – 1,000,000" value={entry}
      onChange={e => setEntry(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); jump(); } }}/></label>
      <button type="button" disabled={!valid} onClick={jump}>Use portrait</button></div>
    <small aria-live="polite">Selected portrait #{(face+1).toLocaleString()}</small>
  </div>;
}
