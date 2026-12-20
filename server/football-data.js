const API_BASE_URL = 'https://api.football-data.org/v4'
const BRAZIL_TIME_ZONE = 'America/Sao_Paulo'

function requireNumber(value, fieldName) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Resposta inválida da API: campo ${fieldName} ausente ou inválido.`)
  }

  return value
}

function getBrazilianDateTime(utcDate) {
  const date = new Date(utcDate)
  if (!Number.isFinite(date.getTime())) {
    throw new Error('Resposta inválida da API: data de partida inválida.')
  }

  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BRAZIL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const dateValues = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]))
  const timeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BRAZIL_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const timeValues = Object.fromEntries(timeParts.map(({ type, value }) => [type, value]))

  return {
    date: `${dateValues.year}-${dateValues.month}-${dateValues.day}`,
    time: `${timeValues.hour}:${timeValues.minute}`,
  }
}

function mapStanding(row) {
  if (!row || !row.team || row.team.id === undefined || !row.team.name) {
    throw new Error('Resposta inválida da API: clube sem identificador ou nome.')
  }

  const team = {
    id: String(row.team.id),
    name: row.team.name,
    shortName: row.team.shortName || row.team.name,
    abbreviation: row.team.tla || row.team.shortName || row.team.name.slice(0, 3).toUpperCase(),
    wins: requireNumber(row.won, 'won'),
    draws: requireNumber(row.draw, 'draw'),
    losses: requireNumber(row.lost, 'lost'),
    goalsFor: requireNumber(row.goalsFor, 'goalsFor'),
    goalsAgainst: requireNumber(row.goalsAgainst, 'goalsAgainst'),
  }

  return {
    ...team,
    position: requireNumber(row.position, 'position'),
    played: requireNumber(row.playedGames, 'playedGames'),
    points: requireNumber(row.points, 'points'),
    goalDifference: requireNumber(row.goalDifference, 'goalDifference'),
  }
}

const HOME_VENUES_BY_TEAM_ID = {
  1783: 'Maracanã',
  1769: 'Allianz Parque',
  1771: 'Mineirão',
  1765: 'Maracanã',
  1768: 'Ligga Arena',
  1777: 'Arena Fonte Nova',
  1766: 'Arena MRV',
  4286: 'Estádio Cícero de Oliveira',
  6685: 'Vila Belmiro',
  1776: 'MorumBis',
  1770: 'Estádio Nilton Santos',
  4241: 'Couto Pereira',
  1780: 'São Januário',
  4364: 'Estádio José Maria de Campos Maia',
  1782: 'Barradão',
  6684: 'Beira-Rio',
  1779: 'Neo Química Arena',
  1767: 'Arena do Grêmio',
  4287: 'Mangueirão',
  1772: 'Arena Condá',
}

function mapFixture(match) {
  if (
    !match ||
    match.id === undefined ||
    !Number.isInteger(match.matchday) ||
    !match.homeTeam ||
    match.homeTeam.id === undefined ||
    !match.awayTeam ||
    match.awayTeam.id === undefined ||
    typeof match.status !== 'string'
  ) {
    throw new Error('Resposta inválida da API: partida incompleta.')
  }

  const { date, time } = getBrazilianDateTime(match.utcDate)
  const fullTime = match.score?.fullTime
  const apiVenue = typeof match.venue === 'string'
    ? match.venue.trim()
    : typeof match.venue?.name === 'string'
      ? match.venue.name.trim()
      : ''
  const venue = apiVenue || HOME_VENUES_BY_TEAM_ID[match.homeTeam.id] || 'Local a confirmar'

  return {
    id: String(match.id),
    round: match.matchday,
    date,
    time,
    homeTeamId: String(match.homeTeam.id),
    awayTeamId: String(match.awayTeam.id),
    venue,
    status: match.status,
    ...(typeof fullTime?.home === 'number' ? { homeScore: fullTime.home } : {}),
    ...(typeof fullTime?.away === 'number' ? { awayScore: fullTime.away } : {}),
  }
}

export function mapCompetitionData(standingsPayload, matchesPayload, updatedAt = new Date().toISOString()) {
  const totalStanding = standingsPayload?.standings?.find((standing) => standing.type === 'TOTAL')
    ?? standingsPayload?.standings?.[0]
  const table = totalStanding?.table

  if (!Array.isArray(table) || table.length === 0 || !Array.isArray(matchesPayload?.matches)) {
    throw new Error('Resposta inválida da API: classificação ou lista de partidas ausente.')
  }

  return {
    teams: table.map((row) => {
      const { position, played, points, goalDifference, ...team } = mapStanding(row)
      return team
    }),
    standings: table.map(mapStanding),
    fixtures: matchesPayload.matches.map(mapFixture),
    updatedAt,
  }
}

export function mapScorers(scorersPayload) {
  if (!Array.isArray(scorersPayload?.scorers)) {
    throw new Error('Resposta inválida da API: lista de artilheiros ausente.')
  }

  return scorersPayload.scorers.map((scorer) => {
    if (
      scorer?.player?.id === undefined ||
      !scorer.player.name ||
      !scorer.team?.name
    ) {
      throw new Error('Resposta inválida da API: artilheiro sem jogador ou clube.')
    }

    const teamName = scorer.team.shortName || scorer.team.name
    const normalizedTeamName = `${scorer.team.name || ''} ${teamName}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
    const displayTeamName = String(scorer.team.id) === '1768'
      || normalizedTeamName.includes('ca paranaense')
      || normalizedTeamName.includes('athletico')
      && (
        normalizedTeamName.includes('paranaense')
        || normalizedTeamName.includes('athletico-pr')
      )
      || normalizedTeamName.trim() === 'paranaense'
      || normalizedTeamName === 'ca paranaense'
      ? 'Athletico-PR'
      : teamName

    return {
      id: String(scorer.player.id),
      name: scorer.player.name,
      teamName: displayTeamName,
      goals: requireNumber(scorer.goals, 'scorer.goals'),
      playedMatches: requireNumber(scorer.playedMatches, 'scorer.playedMatches'),
    }
  })
}

async function fetchJson(url, token) {
  const response = await fetch(url, {
    headers: { 'X-Auth-Token': token },
    signal: AbortSignal.timeout(15_000),
  })

  if (!response.ok) {
    const reason = response.status === 401 || response.status === 403
      ? 'Token da football-data.org inválido ou sem acesso.'
      : response.status === 429
        ? 'Limite de consultas da football-data.org atingido.'
        : `football-data.org respondeu com HTTP ${response.status}.`
    throw new Error(reason)
  }

  return response.json()
}

export async function fetchCompetitionData({ token, season }) {
  if (!token) {
    throw new Error('Configure FOOTBALL_DATA_TOKEN com um token da football-data.org.')
  }

  const encodedSeason = encodeURIComponent(season)
  const competitionUrl = `${API_BASE_URL}/competitions/BSA/standings?season=${encodedSeason}`
  const matchesUrl = `${API_BASE_URL}/competitions/BSA/matches?season=${encodedSeason}`
  const scorersUrl = `${API_BASE_URL}/competitions/BSA/scorers?season=${encodedSeason}`
  const [standingsPayload, matchesPayload] = await Promise.all([
    fetchJson(competitionUrl, token),
    fetchJson(matchesUrl, token),
  ])
  let scorers = []
  let scorersWarning = null

  try {
    scorers = mapScorers(await fetchJson(scorersUrl, token))
  } catch (error) {
    scorersWarning = error instanceof Error
      ? error.message
      : 'Falha inesperada ao carregar a artilharia.'
  }

  return {
    ...mapCompetitionData(standingsPayload, matchesPayload),
    scorers,
    scorersWarning,
  }
}
