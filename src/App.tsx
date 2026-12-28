import { useEffect, useState } from 'react'
import { FixturesSection } from './components/FixturesSection'
import { StandingsTable } from './components/StandingsTable'
import { teams } from './data/teams'
import { fixtures as fallbackFixtures } from './data/fixtures'
import type { Fixture, StandingTeam, Team } from './types/standings'
import {
  canSimulateFixture,
  getSimulatedStandings,
  parseScoreDraft,
} from './utils/simulation'
import type { ScoreDrafts, SimulatedResults } from './utils/simulation'
import { getStandings } from './utils/standings'
import './App.css'

interface CompetitionData {
  teams: Team[]
  standings: StandingTeam[]
  fixtures: Fixture[]
  scorers: Scorer[]
  scorersWarning?: string | null
  stale: boolean
}

interface Scorer {
  id: string
  name: string
  teamName: string
  goals: number
  playedMatches: number
}

type MobileSection = 'standings' | 'fixtures' | 'scorers' | 'simulator'
type FixturesView = 'fixtures' | 'simulator'

const mobileSections: { id: MobileSection; label: string }[] = [
  { id: 'fixtures', label: 'Tabela de jogos' },
  { id: 'standings', label: 'Classificação' },
  { id: 'scorers', label: 'Artilharia' },
  { id: 'simulator', label: 'Simulador' },
]

const mobileMenuSections: { id: MobileSection; label: string }[] = [
  { id: 'fixtures', label: 'Jogos' },
  { id: 'standings', label: 'Classificação' },
  { id: 'scorers', label: 'Artilharia' },
  { id: 'simulator', label: 'Simulador' },
]

const defaultTeamColors: [string, string] = ['#536157', '#ffffff']
const teamDisplayNames: Record<string, string> = {
  flamengo: 'Flamengo',
  'atletico-mg': 'Atlético-MG',
  'athletico-pr': 'Athletico-PR',
  bragantino: 'Bragantino',
  vasco: 'Vasco',
  remo: 'Remo',
}

function cleanTeamName(name: string) {
  return name
    .replace(/\s+(?:Futebol\s+Clube|FC|Esporte\s+Clube|EC|Clube\s+de\s+Regatas|CR)$/i, '')
    .trim()
}

function normalizeScorerTeamName(teamName: string) {
  const normalizedName = teamName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

  return normalizedName.includes('paranaense') ||
    normalizedName.includes('athletico-pr')
    ? 'Athletico-PR'
    : teamName
}

function addTeamColors<T extends Team>(team: T): T & { colors: [string, string] } {
  const knownTeam = teams.find((item) =>
    item.abbreviation === team.abbreviation ||
    item.shortName === team.shortName ||
    item.name === team.name,
  )
  const normalizedNames = `${team.name} ${team.shortName}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  const displayName = normalizedNames.includes('flamengo')
    ? 'Flamengo'
    : normalizedNames.includes('atletico mineiro') || normalizedNames.includes('atletico-mg')
      ? 'Atlético-MG'
      : normalizedNames.includes('athletico paranaense') || normalizedNames.includes('athletico-pr')
        ? 'Athletico-PR'
        : normalizedNames.includes('vasco')
          ? 'Vasco'
          : normalizedNames.includes('remo')
            ? 'Remo'
            : knownTeam
            ? teamDisplayNames[knownTeam.id] ?? knownTeam.shortName
          : cleanTeamName(team.shortName || team.name)

  return {
    ...team,
    name: displayName,
    shortName: displayName,
    colors: knownTeam?.colors ?? defaultTeamColors,
  }
}

function App() {
  const [liveTeams, setLiveTeams] = useState<Team[]>(teams)
  const [standings, setStandings] = useState<StandingTeam[]>(() => getStandings(teams))
  const [fixtures, setFixtures] = useState<Fixture[]>(fallbackFixtures)
  const [scoreDrafts, setScoreDrafts] = useState<ScoreDrafts>({})
  const [fixturesView, setFixturesView] = useState<FixturesView>('fixtures')
  const [scorers, setScorers] = useState<Scorer[]>([])
  const [scorersWarning, setScorersWarning] = useState<string | null>(null)
  const [activeMobileSection, setActiveMobileSection] = useState<MobileSection>('standings')
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const effectiveSimulatedResults: SimulatedResults = Object.fromEntries(
    fixtures
      .filter((fixture) => canSimulateFixture(fixture))
      .flatMap((fixture) => {
        const result = parseScoreDraft(scoreDrafts[fixture.id])
        return result ? [[fixture.id, result]] : []
      }),
  )
  const simulatedStandings = getSimulatedStandings(
    standings,
    fixtures,
    effectiveSimulatedResults,
  )

  function clearRound(round: number) {
    const fixtureIds = new Set(fixtures.filter((fixture) => fixture.round === round).map(({ id }) => id))
    setScoreDrafts((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => !fixtureIds.has(id))),
    )
  }

  function clearAllSimulations() {
    setScoreDrafts({})
  }

  function selectSection(section: MobileSection) {
    setActiveMobileSection(section)
    if (section === 'fixtures' || section === 'simulator') {
      setFixturesView(section)
    }
    setIsMobileMenuOpen(false)
  }

  function navigateToSection(section: MobileSection) {
    selectSection(section)
    const targetId = section === 'standings'
      ? 'classificacao'
      : section === 'scorers'
        ? 'artilharia'
        : 'jogos'
    document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  useEffect(() => {
    let active = true

    async function refreshData() {
      try {
        const response = await fetch('/api/data')
        const body = await response.json() as CompetitionData | { error?: string }

        if (!response.ok) {
          throw new Error('error' in body && body.error ? body.error : 'Não foi possível carregar os dados.')
        }

        const data = body as CompetitionData
        if (!active) return

        setLiveTeams(data.teams.map(addTeamColors))
        setStandings(data.standings.map(addTeamColors))
        setFixtures(data.fixtures)
        setScorers(
          Array.isArray(data.scorers)
            ? data.scorers.map((scorer) => ({
                ...scorer,
                teamName: normalizeScorerTeamName(scorer.teamName),
              }))
            : [],
        )
        setScorersWarning(data.scorersWarning ?? null)
      } catch (error) {
        if (!active) return
        console.error('Falha ao atualizar os dados:', error)
      }
    }

    void refreshData()
    const intervalId = window.setInterval(() => void refreshData(), 60_000)

    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [])

  return (
    <div className="app-shell">
      <header className="mobile-topbar">
        <button
          className={`mobile-menu-toggle${isMobileMenuOpen ? ' mobile-menu-toggle-open' : ''}`}
          type="button"
          aria-label={isMobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
          aria-expanded={isMobileMenuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setIsMobileMenuOpen((isOpen) => !isOpen)}
        >
          <span />
          <span />
          <span />
        </button>
        <div className="mobile-brand">
          <strong>Brasileirão <span className="title-category">Série A</span> <span className="title-year">2027</span></strong>
          <span>{mobileSections.find(({ id }) => id === activeMobileSection)?.label}</span>
        </div>
        {isMobileMenuOpen && (
          <nav className="mobile-navigation" id="mobile-navigation" aria-label="Navegação principal">
            {mobileMenuSections.map(({ id, label }) => (
              <button
                className={activeMobileSection === id ? 'mobile-navigation-active' : ''}
                key={id}
                type="button"
                aria-current={activeMobileSection === id ? 'page' : undefined}
                onClick={() => selectSection(id)}
              >
                {label}
              </button>
            ))}
          </nav>
        )}
      </header>
      <main id="inicio" className="app-main">
        <h1 className="page-title">Brasileirão <span className="title-category">Série A</span> <span className="title-year">2027</span></h1>
        <nav className="desktop-navigation" aria-label="Navegação principal">
          {mobileSections.map(({ id, label }) => (
            <button
              className={activeMobileSection === id ? 'desktop-navigation-active' : ''}
              key={id}
              type="button"
              aria-current={activeMobileSection === id ? 'page' : undefined}
              onClick={() => navigateToSection(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className={`competition-layout mobile-view-${activeMobileSection}`}>
          <section className="standings-section" id="classificacao" data-section="standings">
            {Object.keys(effectiveSimulatedResults).length > 0 && (
              <p className="simulated-standings-note" role="status">
                Classificação com resultados simulados.{' '}
                <button type="button" onClick={clearAllSimulations}>Limpar simulações</button>
              </p>
            )}
            <StandingsTable standings={simulatedStandings} />
          </section>
          <div data-section={fixturesView}>
            <FixturesSection
              fixtures={fixtures}
              teams={liveTeams}
              view={fixturesView}
              drafts={scoreDrafts}
              results={effectiveSimulatedResults}
              onScoreChange={(fixtureId, side, value) =>
                setScoreDrafts((current) => ({
                  ...current,
                  [fixtureId]: {
                    homeScore: current[fixtureId]?.homeScore ??
                      '',
                    awayScore: current[fixtureId]?.awayScore ??
                      '',
                    [side]: value,
                  },
                }))
              }
              onClearRound={clearRound}
              onClearAll={clearAllSimulations}
            />
          </div>
          <section className="scorers-section" id="artilharia" data-section="scorers">
            <div className="scorers-heading">
              <span>BRASILEIRÃO SÉRIE A</span>
              <h2>Artilharia</h2>
            </div>
            {scorers.length > 0 ? (
              <ol className="scorers-list">
                {scorers.map((scorer, index) => (
                  <li className="scorer-row" key={scorer.id}>
                    <span className="scorer-position">{index + 1}</span>
                    <div className="scorer-details">
                      <strong>{scorer.name}</strong>
                      <span>{scorer.teamName} · {scorer.playedMatches} jogos</span>
                    </div>
                    <strong className="scorer-goals">{scorer.goals}<span> gols</span></strong>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="scorers-empty" role="status">
                {scorersWarning
                  ? `Artilharia indisponível: ${scorersWarning}`
                  : 'A artilharia ainda não está disponível. Tente novamente quando os dados forem atualizados.'}
              </p>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}

export default App
