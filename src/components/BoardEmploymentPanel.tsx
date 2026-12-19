import { currentBoardApplication, type BoardEmployment, type BoardVacancy } from '../game/boardEmployment';
import type { previewClubAppointment } from '../game/clubAppointment';
import { budgetMoney } from '../game/clubBudgets';
import { formatMoney } from '../game/contracts';

const financeUnits = (value: number) => `${new Intl.NumberFormat('en-GB').format(value)} FU`;

export function BoardEmploymentPanel({ clubName, board, units = false }: { clubName: string; board: BoardEmployment; units?: boolean }) {
  const money = units ? financeUnits : formatMoney;
  return <article className="panel" aria-label="Board of directors">
    <div className="panel-header">
      <div><p className="eyebrow">Board of directors</p><h3>{clubName}</h3></div>
      <span className={board.review === 'Warning' || board.review === 'Review' || board.outOfWork ? 'chip warning' : 'chip'}>
        {board.review} · {board.confidence}% confidence
      </span>
    </div>
    <ul>
      <li>Regular-season wins: {board.wins} / {board.targetWins}, after {board.played} of {board.totalGames} games.</li>
      <li>Player wages: {money(board.payroll)} / {money(board.wageBudget)} per year.</li>
      {board.academyGoal && <li>Promote a prospect to the senior squad: {board.academyPromoted ? 'Complete' : 'Open'}.</li>}
    </ul>
    <p className="muted">{board.protectedFirstSeason
      ? 'This career started before board dismissals were added. Your job is protected until next season.'
      : 'The board reviews your work during the season. Dismissal decisions take effect at season close.'}</p>
    <ol className="assistant-notes" aria-label="Board correspondence" style={{ listStyle: 'none', padding: 0 }}>
      {board.ledger.slice(-8).reverse().map(({ game, kind, message }, index) => (
        <li key={`${game}-${kind}-${index}`} className="assistant-note">
          <strong>{kind} · {game === 0 ? 'Before league game 1' : `After league game ${game}`}</strong>
          <span>{message}</span>
        </li>
      ))}
    </ol>
  </article>;
}

export function EmploymentJobCentre({ board, vacancies, formerClub, nextSeason, league = 'British Super Basketball League', units = false, onApply, onAccept, onMenu, onExport }: {
  board: BoardEmployment; vacancies: (BoardVacancy & { budget?: ReturnType<typeof previewClubAppointment> })[]; formerClub: string; nextSeason: number;
  league?: string; units?: boolean;
  onApply: (id: string) => void; onAccept: (id: string) => void; onMenu: () => void; onExport: () => void;
}) {
  return <main className="gm-setup-page gm-employment-page">
    <div className="gm-setup-bar">
      <button className="secondary-action" onClick={onMenu}>Main menu</button>
      <button className="secondary-action" onClick={onExport}>Export Save</button>
    </div>
    <section className="gm-job" aria-labelledby="job-centre-heading">
      <header>
        <p className="eyebrow">Season {nextSeason} · {league}</p>
        <h1 id="job-centre-heading">GM job centre</h1>
        <p>{formerClub} dismissed you at the end of Season {board.season}. Your career history remains in this save.</p>
        <p>Apply to an open club. If it makes you an offer, you can accept it or look at another vacancy.</p>
      </header>
      <div className="gm-job-grid">
        {vacancies.map(vacancy => {
          const application = currentBoardApplication(board, vacancy.clubId);
          return <article className="panel gm-job-card" key={vacancy.clubId}>
            <h2>{vacancy.teamName}</h2><p>{vacancy.description}</p>
            {application
              ? <p role="status"><strong>{application.status}.</strong> {application.reason}</p>
              : <button className="secondary-action" onClick={() => onApply(vacancy.clubId)}>Apply to {vacancy.teamName}</button>}
            {vacancy.budget && application?.status !== 'Declined' && <ul aria-label={`${vacancy.teamName} annual player budget`}>
              <li>Annual player budget: <strong>{budgetMoney(vacancy.budget.limit, units)}</strong></li>
              <li>Wages already committed: {budgetMoney(vacancy.budget.payroll, units)}</li>
              <li>Room to sign players: {budgetMoney(vacancy.budget.signingRoom, units)}</li>
              {vacancy.budget.boardTarget !== vacancy.budget.limit &&
                <li>Board wage target: {budgetMoney(vacancy.budget.boardTarget, units)}</li>}
            </ul>}
            {application?.status === 'Offered' && vacancy.budget && <button className="primary-action" onClick={() => onAccept(vacancy.clubId)}>
              Accept {vacancy.teamName} job
            </button>}
          </article>;
        })}
      </div>
      <BoardEmploymentPanel board={board} clubName={formerClub} units={units} />
    </section>
  </main>;
}
