import { useState } from 'react';
import { Globe2, MapPin, CalendarDays, ChevronLeft } from 'lucide-react';
import type { Nation, Team, Position, PlayerArchetype } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import type { TransferClub } from '../game/transferWorld';
import type { StaffDepartment } from '../game/staffDepartment';
import { recruitmentScouts } from '../game/recruitment';
import { continents, continentForNation, missionsFor, regionalScoutQuote, scoutingAllowance, scoutingCountries, scoutingWeeks, type ScoutContinent, type ScoutingWeeks } from '../game/regionalScouting';
import { scoutArchetypes, hasScoutBrief, type ScoutBrief, type ScoutNumberKey } from '../game/regionalScoutBrief';
import { courtPositions } from '../game/positionFamiliarity';
import { fixtureDate } from '../game/fixtureCalendar';
import { useCurrency } from './useCurrency';
import { PlayerNameLink } from './WorldPlayerDirectory';
import map from '../data/scoutingWorldMap.json';
import '../styles/regional-scouting.css';

type Props={team:Team;history:CareerHistory;world:TransferClub[];department?:StaffDepartment;season:number;today:number;busy?:boolean;onBook:(country:Nation,scoutId:string,weeks:ScoutingWeeks,brief?:ScoutBrief)=>void;onPlayer:(id:string)=>void};
const viewBoxes:Record<ScoutContinent,string>={Europe:'156 15 99 51','North America':'0 5 144 83','South America':'95 74 58 75',Asia:'205 6 150 99',Oceania:'271 88 89 70',Africa:'153 46 84 82'};
const geoFor=(nation:Nation)=>nation==='England'||nation==='Scotland'||nation==='Wales'?'United Kingdom':nation==='United States'?'United States of America':nation==='Türkiye'?'Turkey':nation;

export function RegionalScouting({team,history,world,department,season,today,busy,onBook,onPlayer}:Props){
  const {exact,symbol,convert,fromInput}=useCurrency();
  const [continent,setContinent]=useState<ScoutContinent|undefined>(undefined);
  const [selected,setSelected]=useState<Nation|undefined>();
  const [scoutId,setScoutId]=useState('');
  const [weeks,setWeeks]=useState<ScoutingWeeks>(2);
  const [brief,setBrief]=useState<ScoutBrief>({});
  const [wageDraft,setWageDraft]=useState('');
  const countries=scoutingCountries(world,team.id).filter(n=>continentForNation(n)===continent);
  const country=selected&&countries.includes(selected)?selected:countries[0];
  const missions=missionsFor(history,team.id);
  const scouts=recruitmentScouts(department);
  const scout=scouts.find(s=>s.id===scoutId)??scouts.find(s=>!missions.some(m=>m.scoutId===s.id&&m.completedDay===undefined))??scouts[0];
  const quote=country&&scout?regionalScoutQuote({team,history,department,world,country,scoutId:scout.id,weeks,season,today,busy,brief}):undefined;
  const allowance=scoutingAllowance(team,history,season);
  const choose=(value:ScoutContinent|undefined)=>{setContinent(value);setSelected(undefined)};
  const rangeFields=[['Age','minAge','maxAge',16,60],['Height (cm)','minHeight','maxHeight',140,260],['Weight (kg)','minWeight','maxWeight',45,200],['Wingspan (cm)','minWingspan','maxWingspan',140,280]] as const;
  function setNumber(key:ScoutNumberKey,text:string){setBrief(b=>({...b,[key]:text===''?undefined:Number(text)}))}
  return <section className="regional-scouting"  aria-label="World scouting assignments">
    <header className="regional-scouting-header"><div><p className="eyebrow"><Globe2 size={16}/> Recruitment operations</p><h2>World scouting</h2><p>Send scouts to clubs in a country, discover players and build more reliable reports.</p></div><dl><div><dt>Scouting allowance</dt><dd>{exact(allowance.limit)}{allowance.ownerGrant ? <small> · Includes {exact(allowance.ownerGrant)} owner grant</small> : null}</dd></div><div><dt>Committed this season</dt><dd>{exact(allowance.committed)}</dd></div><div><dt>Remaining</dt><dd>{exact(allowance.remaining)}</dd></div></dl></header>
    <div className="regional-scouting-layout"><div className="regional-map-panel">
      <div className="regional-map-tools">{continent&&<button type="button" className="secondary-action" onClick={()=>choose(undefined)}><ChevronLeft size={16}/> World map</button>}<h3>{continent??'Select a continent'}</h3></div>
      <div className="regional-continent-choices" role="group" aria-label="Choose continent">{continents.map(c=><button type="button" className="option-button" key={c} aria-pressed={c===continent} onClick={()=>choose(c)}>{c}</button>)}</div>
      <svg className="regional-map" role="img" aria-label={continent?`${continent} map`:'World map'} viewBox={continent?viewBoxes[continent]:'0 0 360 160'}>
        <rect width="360" height="180" fill="#142233"/>
        {map.filter(c=>c.continent!=='Antarctica').map((c,index)=>{
          const target=countries.find(n=>geoFor(n)===c.name);
          const active=country&&geoFor(country)===c.name;
          return <path key={c.name+index} d={c.path} fill={active?'#ffb260':target?'#527c92':'#34485b'} stroke="#162330" strokeWidth={continent?0.12:0.25} fillRule="evenodd"
            className={target?'regional-map-target':undefined} onClick={target?()=>setSelected(target):undefined}><title>{target??c.name}</title></path>
        })}
      </svg>
      {continent&&<div className="regional-country-select"><label>Country <select aria-label="Scouting country" value={country??''} disabled={!countries.length} onChange={e=>setSelected(e.target.value as Nation)}>
        {!countries.length&&<option value="">No registered clubs yet</option>}{countries.map(n=><option key={n}>{n}</option>)}</select></label>
        <small>{country?`${world.filter(e=>e.club.id!==team.id&&e.club.nation===country).length} registered clubs available to scout`:'This region has no registered clubs in the current game world.'}</small></div>}
      <small>Map: Natural Earth. Country selection refers to club location, not player nationality.</small>
    </div><article className="panel regional-book"><h3><MapPin size={18}/> New assignment</h3>
      <label>Scout <select aria-label="Assign scout" value={scout?.id??''} onChange={e=>setScoutId(e.target.value)}>{!scouts.length&&<option value="">No scouts employed</option>}{scouts.map(s=><option key={s.id} value={s.id}>{s.name} · Scouting {s.scouting}{missions.some(m=>m.scoutId===s.id&&m.completedDay===undefined)?' · On assignment':''}</option>)}</select></label>
      <label>Duration <select aria-label="Scouting duration" value={weeks} onChange={e=>setWeeks(Number(e.target.value) as ScoutingWeeks)}>{scoutingWeeks.map(w=><option key={w} value={w}>{w} {w===1?'week':'weeks'}</option>)}</select></label>
      <details className="regional-brief"><summary>Targeted scouting brief {hasScoutBrief(brief)?'· Active':''}</summary>
        <p>Optional targets. No results are known before the scout returns. Short trips may identify possible matches requiring follow-up.</p>
        <div className="regional-brief-grid">
        {rangeFields.map(([label,low,high,min,max])=><div key={label}><strong>{label}</strong><div className="regional-range">
          <label>Min<input type="number" aria-label={'Minimum '+label} min={min} max={max} value={brief[low]??''} onChange={e=>setNumber(low,e.target.value)}/></label>
          <label>Max<input type="number" aria-label={'Maximum '+label} min={min} max={max} value={brief[high]??''} onChange={e=>setNumber(high,e.target.value)}/></label>
        </div></div>)}
        <label>Primary role<select aria-label="Primary position" value={brief.primary??''} onChange={e=>setBrief(b=>({...b,primary:(e.target.value||undefined) as Position|undefined}))}><option value="">Any</option>{courtPositions.map(p=><option key={p}>{p}</option>)}</select></label>
        <label>Secondary role<select aria-label="Secondary position" value={brief.secondary??''} onChange={e=>setBrief(b=>({...b,secondary:(e.target.value||undefined) as Position|undefined}))}><option value="">Any</option>{courtPositions.map(p=><option key={p}>{p}</option>)}</select></label>
        <label>Playing style<select aria-label="Target playing style" value={brief.archetype??''} onChange={e=>setBrief(b=>({...b,archetype:(e.target.value||undefined) as PlayerArchetype|undefined}))}><option value="">Any</option>{scoutArchetypes.map(a=><option key={a}>{a}</option>)}</select></label>
        <label>Annual wage ceiling ({symbol})<input type="number" aria-label="Annual wage ceiling" min={convert(1)} step="any" value={Number.isNaN(brief.maxAnnualWage)?wageDraft:brief.maxAnnualWage===undefined?'':convert(brief.maxAnnualWage)} onChange={e=>{setWageDraft(e.target.value);setBrief(b=>({...b,maxAnnualWage:e.target.value===''?undefined:fromInput(e.target.valueAsNumber)}))}}/></label>
        </div><button type="button" className="secondary-action" onClick={()=>{setBrief({});setWageDraft('')}}>Clear brief</button>
        <small>Wage refers to current recorded annual pay, not guaranteed new contract terms. Hidden ability and personality are not exact filters.</small>
      </details>
      {quote&&'cost' in quote&&quote.cost&&<dl><div><dt>Additional scout wages</dt><dd>{exact(quote.cost.wages)}</dd></div><div><dt>Travel and expenses</dt><dd>{exact(quote.cost.travel)}</dd></div><div><dt>Total committed now</dt><dd>{exact(quote.cost.total)}</dd></div><div><dt>Report due</dt><dd><CalendarDays size={14}/> {fixtureDate(quote.dueDay,true)}</dd></div></dl>}
      <p className="muted">Longer trips cost more and uncover a wider mix of playing levels, ages and costs with tighter estimates. Base staff salaries are unchanged; supplements and travel use the scouting operations allowance.</p>
      {quote?.reason&&<p role="status">{quote.reason}</p>}
      <button className="primary-action" type="button" disabled={!country||!scout||!quote?.ok} onClick={()=>country&&scout&&onBook(country,scout.id,weeks,brief)}>Confirm assignment</button>
    </article></div>
    <article className="panel regional-missions"><h3>Assignments and reports</h3>{!missions.length&&<p>No scouting assignments booked.</p>}{[...missions].reverse().map(m=><details key={m.id}><summary>{m.country} · {m.scout} · {m.weeks} {m.weeks===1?'week':'weeks'} · {m.completedDay!==undefined?'Report available':`Due ${fixtureDate(m.dueDay)}`}</summary><p>Committed {exact(m.wages+m.travel)} · Wages {exact(m.wages)} · Travel {exact(m.travel)}</p>{m.brief&&<div className="regional-saved-brief"><strong>Saved brief</strong><p>{rangeFields.filter(([,low,high])=>m.brief?.[low]!==undefined||m.brief?.[high]!==undefined).map(([label,low,high])=>label+': '+(m.brief?.[low]??'Any')+'–'+(m.brief?.[high]??'Any')).join(" · ")}{m.brief.primary&&" · Primary "+m.brief.primary}{m.brief.secondary&&" · Secondary "+m.brief.secondary}{m.brief.archetype&&" · "+m.brief.archetype}{m.brief.maxAnnualWage!==undefined&&" · Wage up to "+exact(m.brief.maxAnnualWage)}</p></div>}{m.completedDay===undefined?<p>Report is not available yet. Advance the game calendar.</p>:<ul>{(m.findings??[]).map(f=><li key={f.playerId}><div><strong><PlayerNameLink id={f.playerId} name={f.name}/></strong><span>{f.club} · {f.position} · Age {f.age}{f.category?' · '+f.category:''}</span>{f.annualWage!==undefined&&<span>At report: {exact(f.annualWage)} annual wage{f.estimatedFee!==undefined?' · '+exact(f.estimatedFee)+' indicative transfer fee':''}</span>}{f.briefEvidence&&<span>{f.briefEvidence.status==='matches'?'Meets observed brief':'Possible match · further scouting needed'}{f.briefEvidence.notes.length?' · '+f.briefEvidence.notes.join(' · '):''}</span>}</div><span>Estimated overall {f.low}–{f.high}</span><button type="button" className="secondary-action" onClick={()=>onPlayer(f.playerId)}>Find in market</button></li>)}{!m.findings?.length&&<li>{m.brief?'No eligible leads found matching this brief. Widen your targets or try another country.':'No eligible registrations found.'}</li>}</ul>}</details>)}</article>
  </section>;
}
