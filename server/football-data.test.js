import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchCompetitionData, mapCompetitionData, mapScorers } from './football-data.js'

test('maps official standings, fixtures, and kickoff times to Brazil time', () => {
  const data = mapCompetitionData(
    {
      standings: [{
        type: 'TOTAL',
        table: [{
          position: 1,
          team: { id: 100, name: 'Clube da Casa', shortName: 'Casa', tla: 'CAS' },
          playedGames: 2,
          won: 1,
          draw: 1,
          lost: 0,
          points: 4,
          goalsFor: 3,
          goalsAgainst: 1,
          goalDifference: 2,
        }],
      }],
    },
    {
      matches: [{
        id: 501,
        matchday: 1,
        utcDate: '2026-11-25T18:30:00Z',
        status: 'FINISHED',
        venue: 'Estádio do Clube',
        homeTeam: { id: 100 },
        awayTeam: { id: 200 },
        score: { fullTime: { home: 2, away: 1 } },
      }],
    },
    '2026-11-25T19:00:00.000Z',
  )

  assert.equal(data.standings[0].position, 1)
  assert.equal(data.standings[0].points, 4)
  assert.equal(data.teams[0].id, '100')
  assert.deepEqual(data.fixtures[0], {
    id: '501',
    round: 1,
    date: '2026-11-25',
    time: '15:30',
    homeTeamId: '100',
    awayTeamId: '200',
    venue: 'Estádio do Clube',
    status: 'FINISHED',
    homeScore: 2,
    awayScore: 1,
  })
  assert.equal(data.updatedAt, '2026-11-25T19:00:00.000Z')
})

test('rejects incomplete provider responses instead of serving invalid data', () => {
  assert.throws(
    () => mapCompetitionData({ standings: [] }, { matches: [] }),
    /classificação ou lista de partidas ausente/,
  )
})

test('uses the home team stadium when the provider omits venue', () => {
  const data = mapCompetitionData(
    {
      standings: [{
        type: 'TOTAL',
        table: [{
          position: 1,
          team: { id: 1783, name: 'CR Flamengo', shortName: 'Flamengo', tla: 'FLA' },
          playedGames: 1,
          won: 1,
          draw: 0,
          lost: 0,
          points: 3,
          goalsFor: 1,
          goalsAgainst: 0,
          goalDifference: 1,
        }],
      }],
    },
    {
      matches: [{
        id: 502,
        matchday: 38,
        utcDate: '2026-12-02T22:00:00Z',
        status: 'SCHEDULED',
        homeTeam: { id: 1783, name: 'CR Flamengo' },
        awayTeam: { id: 1769, name: 'SE Palmeiras' },
      }],
    },
  )

  assert.equal(data.fixtures[0].venue, 'Maracanã')
})

test('maps scorer entries with player, team, goals, and appearances', () => {
  assert.deepEqual(
    mapScorers({
      scorers: [{
        player: { id: 42, name: 'Jogador Exemplo' },
        team: { name: 'Clube Exemplo', shortName: 'Exemplo' },
        goals: 8,
        playedMatches: 12,
      }],
    }),
    [{
      id: '42',
      name: 'Jogador Exemplo',
      teamName: 'Exemplo',
      goals: 8,
      playedMatches: 12,
    }],
  )
})

test('shows Athletico-PR instead of Paranaense in the scorer table', () => {
  assert.deepEqual(
    mapScorers({
      scorers: [{
        player: { id: 43, name: 'Viveros' },
        team: { id: 1768, name: 'CA Paranaense', shortName: 'Paranaense' },
        goals: 10,
        playedMatches: 20,
      }],
    }),
    [{
      id: '43',
      name: 'Viveros',
      teamName: 'Athletico-PR',
      goals: 10,
      playedMatches: 20,
    }],
  )
})

test('keeps standings and fixtures available when the scorer endpoint fails', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (String(url).includes('/scorers?')) {
      return { ok: false, status: 403 }
    }

    const body = String(url).includes('/standings?')
      ? {
          standings: [{
            type: 'TOTAL',
            table: [{
              position: 1,
              team: { id: 100, name: 'Clube da Casa', shortName: 'Casa', tla: 'CAS' },
              playedGames: 2,
              won: 1,
              draw: 1,
              lost: 0,
              points: 4,
              goalsFor: 3,
              goalsAgainst: 1,
              goalDifference: 2,
            }],
          }],
        }
      : { matches: [] }

    return { ok: true, json: async () => body }
  }

  try {
    const data = await fetchCompetitionData({ token: 'test-token', season: '2026' })
    assert.equal(data.standings.length, 1)
    assert.deepEqual(data.fixtures, [])
    assert.deepEqual(data.scorers, [])
    assert.match(data.scorersWarning, /sem acesso/)
  } finally {
    globalThis.fetch = originalFetch
  }
})
