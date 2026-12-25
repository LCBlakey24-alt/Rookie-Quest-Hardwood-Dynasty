import { useLayoutEffect, useRef, useState } from 'react';
import { ControllerHints } from './ControllerHints';
import { ReportIssueButton } from './ReportIssue';
import { allocatedManagerPoints, availableManagerPoints, createManagerProfile, defaultNewProfile, managerBackgrounds, managerCoachingPractice, managerRank,
  managerRenewalFactor, managerSkills, managerTalkTrust, profileSkills, skillDetails, skillLabels, skillMax, startingPointBudget,
  startingSkillMax, xpPerPoint, type ManagerBackground, type ManagerProfile, type ManagerSkill, type ManagerSkills } from '../game/managerProfile';
import '../styles/manager-profile.css';

function ProfileFields({initial, season, lockedBackground, done, firstStep=false}:{
  initial:ManagerProfile; season:number; lockedBackground?:boolean; firstStep?:boolean; done:(profile:ManagerProfile)=>void;
}){
  const [name,setName]=useState(initial.name),[age,setAge]=useState(initial.age);
  const [background,setBackground]=useState<ManagerBackground>(initial.background);
  const [base,setBase]=useState<ManagerSkills>({...initial.base});
  const points=managerSkills.reduce((sum,key)=>sum+base[key],0);
  const profile=createManagerProfile({name,age,background,base},season);
  function changeBackground(next:ManagerBackground){setBackground(next);setBase({...managerBackgrounds[next].base});}
  return <section className="manager-profile-fields" aria-label="Manager identity">
    <div className="manager-profile-identity"><label>Manager name <input value={name} maxLength={48} onChange={event=>setName(event.target.value)} /></label>
      <label>Starting age <input type="number" min={18} max={80} value={Number.isFinite(age)?age:''} onChange={event=>setAge(event.target.value===''?NaN:Number(event.target.value))}/></label></div>
    <label>Background <select disabled={lockedBackground} value={background} onChange={event=>changeBackground(event.target.value as ManagerBackground)}>
      {Object.entries(managerBackgrounds).map(([key,b])=><option value={key} key={key}>{b.label}</option>)}</select></label>
    <p>{managerBackgrounds[background].detail} Starting age is descriptive; every background has nine starting points.</p>
    <div className="manager-profile-skills">{managerSkills.map(skill=><article key={skill}>
      <strong>{skillLabels[skill]} <span>{base[skill]}/{startingSkillMax}</span></strong>
      <p>{skillDetails[skill]}</p>
      {background==='custom'&& <div className="manager-profile-controls">
        <button type="button" className="secondary-action" aria-label={'Remove '+skillLabels[skill]+' starting point'} disabled={base[skill]<=1} onClick={()=>setBase(v=>({...v,[skill]:v[skill]-1}))}>−</button>
        <button type="button" className="secondary-action" aria-label={'Add '+skillLabels[skill]+' starting point'} disabled={points>=startingPointBudget||base[skill]>=startingSkillMax} onClick={()=>setBase(v=>({...v,[skill]:v[skill]+1}))}>+</button>
      </div>}
    </article>)}</div>
    <p className="muted">Starting points {points}/{startingPointBudget}. Ages 18–80; experienced backgrounds start at age 25 or above. Name is a fictional, local career identity.</p>
    <button type="button" className="primary-action" data-controller-primary={firstStep||undefined} disabled={!profile} onClick={()=>profile&&done(profile)}>Confirm manager profile</button>
  </section>;
}

/** Confirm the manager before choosing a league. Draft identity is not a saved career. */
export function ManagerSetupScreen({profile,done,back}:{profile:ManagerProfile;done:(next:ManagerProfile)=>void;back:()=>void}){
  const title=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{window.scrollTo(0,0);title.current?.focus({preventScroll:true});},[]);
  return <main className="gm-setup-page manager-setup-screen">
    <div className="gm-setup-bar">
      <button type="button" className="secondary-action" data-controller-back onClick={back}>Back to main menu</button>
      <ControllerHints back primary="Focus confirm"/>
      <ReportIssueButton screen="Manager creation"/>
    </div>
    <section className="manager-setup-card panel" aria-label="Create manager">
      <header><p className="muted">Step 1 of 3 · Manager identity</p>
      <h1 ref={title} tabIndex={-1}>Create your manager</h1>
      <p>Choose your identity, background and starting abilities before looking at club offers.</p></header>
      <ProfileFields initial={profile} season={1} firstStep done={done}/>
    </section>
  </main>;
}

export function ManagerProfileSetup({profile,onChange,disabled}:{profile:ManagerProfile;onChange:(p:ManagerProfile)=>void;disabled?:boolean}){
  const dialog=useRef<HTMLDialogElement>(null),[open,setOpen]=useState(false);
  return <>
    <div className="manager-profile-setup"><span><strong>{profile.name}</strong> · {managerBackgrounds[profile.background].label}</span>
      <button type="button" className="secondary-action" disabled={disabled} onClick={()=>{setOpen(true);dialog.current?.showModal();}}>Edit manager identity</button></div>
    <dialog ref={dialog} className="manager-profile-dialog" aria-label="Create manager profile" onClose={()=>setOpen(false)}>
      <header><h2>Manager identity</h2><button type="button" className="secondary-action" onClick={()=>dialog.current?.close()}>Cancel</button></header>
      {open&&<ProfileFields initial={profile} season={1} done={next=>{onChange(next);dialog.current?.close();}}/>}
    </dialog>
  </>;
}

export function ManagerProfileOfficeButton({profile,season,disabled,onCreate,onAllocate}:{
  profile?:ManagerProfile; season:number; disabled?:boolean;onCreate:(p:ManagerProfile)=>void;
  onAllocate:(skill:ManagerSkill,expectedSpent:number)=>void;
}){
  const dialog=useRef<HTMLDialogElement>(null),[open,setOpen]=useState(false);
  const points=availableManagerPoints(profile),skills=profileSkills(profile);
  const effective=(skill:ManagerSkill)=>{
    if(skill==='communication'){const n=managerTalkTrust(profile,3)-3;return `${n>0?'+':''}${n} trust on a supportive conversation (before caps)`;}
    if(skill==='coaching')return `${managerCoachingPractice(profile).toFixed(2)} preparation per manager-led offence/defence session (neutral 0.75)`;
    const n=(managerRenewalFactor(profile)-1)*100;return `${n>0?'+':''}${n.toFixed(1)}% pre-floor renewal asking factor`;
  };
  return <>
    <button type="button" className="secondary-action office-profile-action" disabled={disabled} onClick={()=>{setOpen(true);dialog.current?.showModal();}}>GM profile{points>0?` · ${points} points`:''}</button>
    <dialog ref={dialog} className="manager-profile-dialog" aria-label="GM career profile" onClose={()=>setOpen(false)}>
      <header><h2>GM career profile</h2><button type="button" className="secondary-action" onClick={()=>dialog.current?.close()}>Close</button></header>
      {open&&(profile?<section className="manager-profile-fields">
        <h3>{profile.name} · Age {profile.age+Math.max(0,season-profile.startSeason)}</h3>
        <p>{managerBackgrounds[profile.background].label} · <strong>{managerRank(profile)}</strong> · {profile.experience} XP · {points} unspent points</p>
        <progress aria-label="Experience to next skill point" max={xpPerPoint} value={profile.experience%xpPerPoint}/>
        <small>4 XP per settled managed game, +2 for a win, +20 for an archived season and +25 for a title. One skill point per 60 XP, up to the skill ceiling.</small>
        <div className="manager-profile-skills">{managerSkills.map(skill=><article key={skill}>
          <strong>{skillLabels[skill]} <span>{skills[skill]}/{skillMax}</span></strong>
          <p>{effective(skill)}.</p><small>{skillDetails[skill]}</small>
          <button type="button" className="secondary-action" disabled={disabled||points<=0||skills[skill]>=skillMax} aria-label={'Improve '+skillLabels[skill]} onClick={()=>onAllocate(skill,allocatedManagerPoints(profile))}>Spend one point</button>
        </article>)}</div>
      </section>:<>
        <p>This older career has its original neutral management effects. You can start a balanced profile now, without retroactive XP or background bonuses.</p>
        <ProfileFields initial={defaultNewProfile(season)} season={season} lockedBackground done={next=>onCreate(next)}/>
      </>)}
    </dialog>
  </>;
}
