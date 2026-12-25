import { ReportIssueButton } from './ReportIssue';
import { useCurrency } from './useCurrency';
import { objectivePlanFor,currentBoardApplication, type BoardEmployment, type BoardVacancy } from '../game/boardEmployment';
import type { previewClubAppointment } from '../game/clubAppointment';
import { clubThemeProperties } from '../game/clubTheme';
import type { Team } from '../types/basketball';
import { ClubMark } from './ClubMark';
import { Meter } from './Figures';

export function BoardEmploymentPanel({ clubName, board, reputation }: { clubName: string; board: BoardEmployment;
  /** Where the club's reputation stands, or where the finished season is taking it. */
  reputation?: string }) {
  const { exact: formatMoney, boardLetter } = useCurrency();
  const plan=objectivePlanFor(board);
  return <article className="panel" aria-label="Board of directors">
    <div className="panel-header">
      <div><p className="eyebrow">Board of directors</p><h3>{clubName}</h3></div>
      <span className={board.review === 'Warning' || board.review === 'Review' || board.outOfWork ? 'chip warning' : 'chip'}>
        {board.review} · {board.confidence}% confidence
      </span>
    </div>
    <ul className="objective-list">
      <li>Regular-season wins: <b>{board.wins} / {board.targetWins}</b>, after {board.played} of {board.totalGames} games.
        <Meter value={board.wins} max={board.targetWins} mark={board.targetWins * board.played / Math.max(1, board.totalGames)} /></li>
      <li>Stretch ambition: <b>{board.wins} / {plan.stretchWins}</b> wins · {board.wins>=plan.stretchWins?'Achieved':'In progress'}. Not a new dismissal threshold.</li>
      <li>Player wages: <b>{formatMoney(board.payroll)} / {formatMoney(board.wageBudget)}</b> per year.
        <Meter value={board.payroll} max={board.wageBudget} tone={board.payroll > board.wageBudget ? 'poor' : 'quiet'} /></li>
      {board.academyGoal && <li>Promote a prospect to the senior squad: <b>{board.academyPromoted ? 'Complete' : 'Open'}</b>.</li>}
      {reputation && <li>{reputation} A better name brings bigger crowds and budgets, and a board that expects more.</li>}
    </ul>
    <p className="muted">{board.protectedFirstSeason
      ? 'This career started before board dismissals were added. Your job is protected until next season.'
      : 'The board reviews your work during the season. Quarter-season reviews continue after the original target is achieved. Dismissal decisions take effect at season close.'}</p>
    <ol className="assistant-notes" aria-label="Board correspondence" style={{ listStyle: 'none', padding: 0 }}>
      {board.ledger.slice(-8).reverse().map(({ game, kind, message }, index) => (
        <li key={`${game}-${kind}-${index}`} className="assistant-note">
          <strong>{kind} · {game === 0 ? 'Before league game 1' : `After league game ${game}`}</strong>
          <span>{boardLetter(message)}</span>
        </li>
      ))}
    </ol>
  </article>;
}

export function EmploymentJobCentre({ board, vacancies, teams, formerClub, nextSeason, league = 'British Super Basketball League', onApply, onAccept, onMenu, onExport }: {
  board: BoardEmployment; vacancies: (BoardVacancy & { budget?: ReturnType<typeof previewClubAppointment> })[]; teams: Team[]; formerClub: string; nextSeason: number;
  league?: string;
  onApply: (id: string) => void; onAccept: (id: string) => void; onMenu: () => void; onExport: () => void;
}) {
  const { exact } = useCurrency(), former = teams.find(({ name }) => name === formerClub);
  return <main className="gm-setup-page gm-employment-page" style={former && clubThemeProperties(former)}>
    <div className="gm-setup-bar">
      <button className="secondary-action" onClick={onMenu}>Main menu</button>
      <button className="secondary-action" onClick={onExport}>Export Save</button>
      <ReportIssueButton screen="Job centre" />
    </div>
    <section className="gm-job gm-job-centre" aria-labelledby="job-centre-heading">
      <header>
        <p className="eyebrow">Season {nextSeason} · {league}</p>
        <h1 id="job-centre-heading">GM job centre</h1>
        <p>{formerClub} dismissed you at the end of Season {board.season}. Your career history remains in this save.</p>
        <p>Apply to an open club. If it makes you an offer, you can accept it or look at another vacancy.</p>
      </header>
      <div className="gm-job-grid">
        {vacancies.map(vacancy => {
          const application = currentBoardApplication(board, vacancy.clubId);
          const club = teams.find(({ id }) => id === vacancy.clubId);
          return <article className="panel gm-job-card" key={vacancy.clubId} data-answer={application?.status} style={club && clubThemeProperties(club)}>
            <header><ClubMark standing={{ teamId: vacancy.clubId, teamName: vacancy.teamName }} teams={teams} size={64} />
              <div><h2>{vacancy.teamName}</h2><p>{vacancy.description}</p></div></header>
            {vacancy.budget && application?.status !== 'Declined' && <ul aria-label={`${vacancy.teamName} annual player budget`}>
              <li>Annual player budget: <strong>{exact(vacancy.budget.limit)}</strong></li>
              <li>Wages already committed: <strong>{exact(vacancy.budget.payroll)}</strong></li>
              <li>Room to sign players: <strong>{exact(vacancy.budget.signingRoom)}</strong></li>
              {vacancy.budget.boardTarget !== vacancy.budget.limit &&
                <li>Board wage target: <strong>{exact(vacancy.budget.boardTarget)}</strong></li>}
            </ul>}
            {application
              ? <p role="status"><strong>{application.status}.</strong> {application.reason}</p>
              : <button className="secondary-action" onClick={() => onApply(vacancy.clubId)}>Apply to {vacancy.teamName}</button>}
            {application?.status === 'Offered' && vacancy.budget && <button className="primary-action" onClick={() => onAccept(vacancy.clubId)}>
              Accept {vacancy.teamName} job
            </button>}
          </article>;
        })}
      </div>
      <BoardEmploymentPanel board={board} clubName={formerClub} />
    </section>
  </main>;
}
