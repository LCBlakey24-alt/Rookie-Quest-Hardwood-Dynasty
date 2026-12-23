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
