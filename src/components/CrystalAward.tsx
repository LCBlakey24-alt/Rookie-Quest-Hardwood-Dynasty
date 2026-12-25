/** The league trophy, drawn once and used on the office shelf, in the cabinet and on trophy night. */
export function CrystalAward({ className = 'office-crystal' }: { className?: string }) {
  return <svg className={className} viewBox="0 0 60 86" aria-hidden="true">
    <path fill="#af7842" d="M3 19L21 30 29 67 16 58Z M57 19L39 30 31 67 44 58Z"/>
    <path fill="#f8d998" d="M30 1L45 13 33 67H27L15 13Z"/>
    <path fill="#fffae4" d="M30 1L30 62 15 13Z"/>
    <path fill="#936137" d="M30 20L36 32 30 47 24 32Z"/>
    <path fill="#282f39" stroke="#efc47c" d="M14 66H46L52 82H8Z"/>
    <path fill="#d1a868" d="M19 70H41V78H19Z"/>
  </svg>;
}

/** Original fictional trophy silhouettes; no official league logos or replica assets. */
export function CompetitionAward({ league, className='office-crystal' }: { league?: string; className?: string }) {
  if(!league||league==='BSBL')return <CrystalAward className={className}/>;
  if(league==='NABL')return <svg className={className} viewBox="0 0 60 86" aria-hidden="true">
    <circle cx="30" cy="20" r="18" fill="#e9b35d" stroke="#8f602d" strokeWidth="2"/>
    <path d="M30 2V38 M12 20H48 M17 7Q31 20 17 33 M43 7Q29 20 43 33" stroke="#8f602d" fill="none" strokeWidth="1.8"/>
    <path fill="#f8db9c" d="M25 37H35L39 67H21Z"/><path fill="#ae7736" d="M30 37H35L39 67H30Z"/>
    <path fill="#282f39" stroke="#efc47c" d="M14 66H46L52 82H8Z"/><path fill="#d1a868" d="M19 71H41V78H19Z"/>
  </svg>;
  return <svg className={className} viewBox="0 0 60 86" aria-hidden="true">
    <path d="M14 16H3V29Q3 45 23 47 M46 16H57V29Q57 45 37 47" stroke="#ce9848" strokeWidth="5" fill="none"/>
    <path d="M12 8H48V30Q48 46 33 53V67H27V53Q12 46 12 30Z" fill="#f8d998"/>
    <path d="M30 8H48V30Q48 46 33 53V67H30Z" fill="#b98037"/>
    <path d="M12 11H48" stroke="#fff3c8" strokeWidth="3"/>
    <path fill="#282f39" stroke="#efc47c" d="M14 66H46L52 82H8Z"/><path fill="#d1a868" d="M19 71H41V78H19Z"/>
  </svg>;
}
