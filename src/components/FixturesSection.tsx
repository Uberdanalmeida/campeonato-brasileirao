import { useMemo, useState } from 'react'
import type { Fixture, Team } from '../types/standings'
import { canSimulateFixture } from '../utils/simulation'
import type {
  MatchResult,
  ScoreDraft,
  ScoreDrafts,
  SimulatedResults,
} from '../utils/simulation'
import './FixturesSection.css'

type FixturesView = 'fixtures' | 'simulator'

interface FixturesSectionProps {
  fixtures: Fixture[]
  teams: Team[]
  view: FixturesView
  drafts: ScoreDrafts
  results: SimulatedResults
  onScoreChange: (fixtureId: string, side: 'homeScore' | 'awayScore', value: string) => void
  onClearRound: (round: number) => void
  onClearAll: () => void
}

function getTeam(fixture: Fixture, side: 'home' | 'away', teamsById: Map<string, Team>): Team {
  const team = teamsById.get(side === 'home' ? fixture.homeTeamId : fixture.awayTeamId)

  if (!team) {
    throw new Error(`Clube não encontrado para a partida ${fixture.id}`)
  }

  return team
}

function formatFixtureDate(date: string, dateRange?: string) {
  if (dateRange) {
    return {
      shortDate: dateRange,
      weekday: 'Datas da rodada',
    }
  }

  const parsedDate = new Date(`${date}T12:00:00-03:00`)
  const weekday = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    timeZone: 'America/Sao_Paulo',
  }).format(parsedDate)
  const day = String(parsedDate.getDate()).padStart(2, '0')
  const month = String(parsedDate.getMonth() + 1).padStart(2, '0')

  return {
    shortDate: `${day}/${month}`,
    weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1),
  }
}

interface FixtureCardProps {
  fixture: Fixture
  teamsById: Map<string, Team>
  view: FixturesView
  draft?: ScoreDraft
  result?: MatchResult
  isSimulated: boolean
  onScoreChange: (fixtureId: string, side: 'homeScore' | 'awayScore', value: string) => void
}

function FixtureCard({
  fixture,
  teamsById,
  view,
  draft,
  result,
  isSimulated,
  onScoreChange,
}: FixtureCardProps) {
  const homeTeam = getTeam(fixture, 'home', teamsById)
  const awayTeam = getTeam(fixture, 'away', teamsById)
  const formattedDate = formatFixtureDate(fixture.date, fixture.dateRange)
  const venue = fixture.venue?.trim() || 'Local a confirmar'
  const hasScore = isSimulated ||
    (typeof fixture.homeScore === 'number' && typeof fixture.awayScore === 'number')
  const score = isSimulated
    ? `${result?.homeScore} x ${result?.awayScore}`
    : `${fixture.homeScore} x ${fixture.awayScore}`
  const canPlay = canSimulateFixture(fixture)
  const isEditing = view === 'simulator' && canPlay
  const matchStatus = fixture.status === 'IN_PLAY'
    ? 'AO VIVO'
    : fixture.status === 'PAUSED'
      ? 'INTERVALO'
      : fixture.status === 'FINISHED'
        ? 'ENCERRADO'
        : fixture.status === 'POSTPONED'
          ? 'ADIADO'
          : fixture.status === 'CANCELLED'
            ? 'CANCELADO'
              : isSimulated
                ? 'SIMULADO'
                : fixture.time

  return (
    <article className="fixture-card">
      <div className="fixture-local">
        <span title={venue}>{venue}</span>
        <div className="fixture-date">
          <strong>{formattedDate.shortDate}</strong>
          <em>{formattedDate.weekday}</em>
        </div>
        <small>{matchStatus}</small>
      </div>
      <div
        className={`fixture-matchup${isEditing ? ' fixture-matchup-simulating' : ''}`}
        aria-label={`${homeTeam.shortName || homeTeam.name} x ${awayTeam.shortName || awayTeam.name}`}
      >
        <span className="fixture-home">{homeTeam.shortName || homeTeam.name}</span>
        {isEditing ? (
          <>
            <label>
              <span className="visually-hidden">Gols do {homeTeam.shortName || homeTeam.name}</span>
              <input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={draft?.homeScore ?? ''}
                onChange={(event) => onScoreChange(fixture.id, 'homeScore', event.target.value)}
              />
            </label>
            <strong aria-hidden="true">x</strong>
            <label>
              <span className="visually-hidden">Gols do {awayTeam.shortName || awayTeam.name}</span>
              <input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={draft?.awayScore ?? ''}
                onChange={(event) => onScoreChange(fixture.id, 'awayScore', event.target.value)}
              />
            </label>
          </>
        ) : (
          <strong>{hasScore ? score : 'X'}</strong>
        )}
        <span className="fixture-away">{awayTeam.shortName || awayTeam.name}</span>
      </div>
      {view === 'simulator' && !canPlay && (
        <span className="fixture-official-result">Partida já realizada</span>
      )}
    </article>
  )
}

export function FixturesSection({
  fixtures,
  teams,
  view,
  drafts,
  results,
  onScoreChange,
  onClearRound,
  onClearAll,
}: FixturesSectionProps) {
  const teamsById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams])
  const rounds = useMemo(
    () => [...new Set(
      (view === 'simulator' ? fixtures.filter(canSimulateFixture) : fixtures)
        .map((fixture) => fixture.round),
    )].sort((a, b) => a - b),
    [fixtures, view],
  )
  const defaultRound = useMemo(() => {
    if (view === 'simulator') {
      return rounds[0] ?? 1
    }

    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
    return fixtures.find(
      (fixture) => (fixture.dateRangeEnd ?? fixture.date) >= today && fixture.status !== 'FINISHED',
    )?.round ?? rounds[rounds.length - 1] ?? 1
  }, [fixtures, rounds, view])
  const [selectedRound, setSelectedRound] = useState<number | null>(null)
  const activeRound = selectedRound !== null && rounds.includes(selectedRound)
    ? selectedRound
    : defaultRound

  const roundFixtures = useMemo(
    () => fixtures.filter((fixture) => fixture.round === activeRound),
    [fixtures, activeRound],
  )
  const hasRoundResults = roundFixtures.some(
    (fixture) => Boolean(results[fixture.id] || drafts[fixture.id]),
  )
  const hasResults = Object.keys(drafts).length > 0

  const changeRound = (direction: -1 | 1) => {
    if (rounds.length === 0) {
      return
    }

    setSelectedRound((selected) => {
      const currentIndex = rounds.indexOf(selected ?? activeRound)
      const nextIndex = (currentIndex + direction + rounds.length) % rounds.length
      return rounds[nextIndex]
    })
  }

  return (
    <section className="fixtures-section" id="jogos">
      <div className="fixtures-heading">
        {view !== 'simulator' && (
          <div className="fixtures-heading-title">
            <h2>Jogos da rodada</h2>
          </div>
        )}
        {view === 'simulator' && hasResults && (
          <button className="fixture-clear-all" type="button" onClick={onClearAll}>
            Limpar tudo
          </button>
        )}
      </div>

      <div className="fixture-round-nav" aria-label="Navegação por rodada">
        <button
          className="fixture-round-arrow"
          onClick={() => changeRound(-1)}
          type="button"
          aria-label="Rodada anterior"
          disabled={rounds.length < 2}
        >
          ‹
        </button>
        <span className="fixture-round-label">
          {rounds.length > 0 ? `${activeRound}ª RODADA` : 'SEM RODADAS PENDENTES'}
        </span>
        <button
          className="fixture-round-arrow"
          onClick={() => changeRound(1)}
          type="button"
          aria-label="Próxima rodada"
          disabled={rounds.length < 2}
        >
          ›
        </button>
      </div>

      {view === 'simulator' && (
        <div className="fixture-simulator-actions">
          {hasRoundResults && (
            <button type="button" onClick={() => onClearRound(activeRound)}>
              Limpar rodada
            </button>
          )}
        </div>
      )}

      <div className="fixture-days" aria-live="polite">
        <div className="fixture-grid">
          {roundFixtures.map((fixture) => (
            <FixtureCard
              fixture={fixture}
              teamsById={teamsById}
              view={view}
              draft={drafts[fixture.id]}
              result={results[fixture.id]}
              isSimulated={Boolean(results[fixture.id])}
              onScoreChange={onScoreChange}
              key={fixture.id}
            />
          ))}
        </div>
        {roundFixtures.length === 0 && (
          <div className="fixtures-empty" role="status">
            {view === 'simulator'
              ? 'Todas as partidas foram realizadas.'
              : 'Não há jogos programados para essa rodada.'}
          </div>
        )}
      </div>
      {view === 'simulator' && (
        <p className="fixture-simulator-disclaimer">
          Os resultados informados são cenários e não alteram os resultados oficiais.
        </p>
      )}
    </section>
  )
}
