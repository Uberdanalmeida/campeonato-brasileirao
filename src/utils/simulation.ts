import type { Fixture, StandingTeam } from '../types/standings'

export interface MatchResult {
  homeScore: number
  awayScore: number
}

export interface ScoreDraft {
  homeScore: string
  awayScore: string
}

export type SimulatedResults = Record<string, MatchResult>
export type ScoreDrafts = Record<string, ScoreDraft>

export function canSimulateFixture(fixture: Fixture): boolean {
  const hasOfficialScore =
    typeof fixture.homeScore === 'number' && typeof fixture.awayScore === 'number'

  return !hasOfficialScore &&
    fixture.status !== 'FINISHED' &&
    fixture.status !== 'CANCELLED' &&
    fixture.status !== 'POSTPONED' &&
    fixture.status !== 'IN_PLAY' &&
    fixture.status !== 'PAUSED' &&
    fixture.status !== 'SUSPENDED'
}

export function parseScoreDraft(draft?: ScoreDraft): MatchResult | null {
  if (!draft || draft.homeScore.trim() === '' || draft.awayScore.trim() === '') {
    return null
  }

  const homeScore = Number(draft.homeScore)
  const awayScore = Number(draft.awayScore)

  if (
    !Number.isInteger(homeScore) ||
    !Number.isInteger(awayScore) ||
    homeScore < 0 ||
    awayScore < 0
  ) {
    return null
  }

  return { homeScore, awayScore }
}

export function getSimulatedStandings(
  standings: StandingTeam[],
  fixtures: Fixture[],
  results: SimulatedResults,
): StandingTeam[] {
  const updatedStandings = new Map(standings.map((team) => [team.id, { ...team }]))

  fixtures.forEach((fixture) => {
    const result = results[fixture.id]
    if (!result || !canSimulateFixture(fixture)) return

    const homeTeam = updatedStandings.get(fixture.homeTeamId)
    const awayTeam = updatedStandings.get(fixture.awayTeamId)

    if (!homeTeam || !awayTeam) {
      throw new Error(`Clube não encontrado para a simulação ${fixture.id}`)
    }

    homeTeam.played += 1
    awayTeam.played += 1
    homeTeam.goalsFor += result.homeScore
    homeTeam.goalsAgainst += result.awayScore
    awayTeam.goalsFor += result.awayScore
    awayTeam.goalsAgainst += result.homeScore

    if (result.homeScore > result.awayScore) {
      homeTeam.wins += 1
      homeTeam.points += 3
      awayTeam.losses += 1
    } else if (result.homeScore < result.awayScore) {
      awayTeam.wins += 1
      awayTeam.points += 3
      homeTeam.losses += 1
    } else {
      homeTeam.draws += 1
      awayTeam.draws += 1
      homeTeam.points += 1
      awayTeam.points += 1
    }

    homeTeam.goalDifference = homeTeam.goalsFor - homeTeam.goalsAgainst
    awayTeam.goalDifference = awayTeam.goalsFor - awayTeam.goalsAgainst
  })

  return [...updatedStandings.values()]
    .sort((a, b) =>
      b.points - a.points ||
      b.wins - a.wins ||
      b.goalDifference - a.goalDifference ||
      b.goalsFor - a.goalsFor ||
      a.name.localeCompare(b.name, 'pt-BR'),
    )
    .map((team, index) => ({ ...team, position: index + 1 }))
}
