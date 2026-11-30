import { useEffect, useMemo, useState, type JSX } from 'react'
import {
  character,
  characterInfo,
  profileImageUrl,
  subscribeCharacter,
  subscribeCharacterInfo,
  subscribeProfileImageUrl,
  useClock,
  useGameFacts,
  useModOn,
  useNpcRelationships,
  usePlayerProfilePicture,
  useRosterIds
} from '@vx/modkit/renderer'
import {
  affectionFor,
  dispositionOf,
  emptyFlags,
  relationshipTagOf,
  zoneOf,
  type CharFlags,
  type CharInfo,
  type Character,
  type Disposition,
  type NpcEncounter,
  type NpcRelationship
} from '@vx/modkit/shared'
import { RelationshipChartIcon } from './RelationshipChartIcon'

const MOD_ID = 'relationship-chart'

const DISPOSITION_LABELS: Record<Disposition, string> = {
  devoted: 'Devoted',
  trusted: 'Trusted',
  friendly: 'Friendly',
  neutral: 'Neutral',
  annoyed: 'Annoyed',
  hostile: 'Hostile'
}

function pairKeyOf(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

const PLAYER_ID = '__player__'
const SVG_W = 760
const SVG_H = 520

type GraphFilter = 'all' | 'romance' | 'friends' | 'drama' | 'player'

type EdgeKind = 'lover' | 'crush' | 'friend' | 'neutral' | 'enemy'

interface GraphNode {
  id: string
  isPlayer: boolean
  name: string
  fullName: string
  x: number
  y: number
  radius: number
  avatarUrl: string | null
  ringColor: string
  badgeText?: string
}

interface GraphEdge {
  key: string
  a: string
  b: string
  kind: EdgeKind
  color: string
  dashed: boolean
  strokeWidth: number
  /** Directional crush arrows: `'a->b' | 'b->a' | 'both'`. */
  arrow?: 'a->b' | 'b->a' | 'both'
  label: string
  isPlayerEdge: boolean
  npcPair?: NpcRelationship
  playerAffection?: number
  playerFlags?: CharFlags
}

/**
 * Theme-aware colours, defined per day/night theme in RelationshipChart.css. These are CSS
 * `var()` references, so apply them through `style` — SVG presentation attributes ignore `var()`.
 */
const EDGE_COLORS: Record<EdgeKind, string> = {
  lover: 'var(--rel-lover)',
  crush: 'var(--rel-crush)',
  friend: 'var(--rel-friend)',
  neutral: 'var(--rel-neutral)',
  enemy: 'var(--rel-enemy)'
}

/** Computes node positions with Player at middle-top and up to 24 NPCs in 1 or 2 lower arcs. */
function layoutNodes(
  roster: readonly string[],
  characters: Readonly<Record<string, Character | undefined>>,
  charInfo: Readonly<Record<string, CharInfo | undefined>>,
  avatarUrls: Readonly<Record<string, string | undefined>>,
  today: number,
  playerName: string,
  playerFullName: string,
  playerPicture: string | null
): GraphNode[] {
  const nodes: GraphNode[] = [
    {
      id: PLAYER_ID,
      isPlayer: true,
      name: playerName,
      fullName: playerFullName,
      x: SVG_W / 2,
      y: 58,
      radius: 26,
      avatarUrl: playerPicture,
      ringColor: 'var(--vu-accent)'
    }
  ]

  const count = roster.length
  if (count === 0) return nodes

  const cx = SVG_W / 2
  const innerCount = count <= 12 ? count : Math.min(10, Math.ceil(count * 0.42))
  const outerCount = count - innerCount

  const placeArc = (ids: readonly string[], rx: number, ry: number, cy: number, startDeg: number, endDeg: number): void => {
    const n = ids.length
    ids.forEach((id, idx) => {
      const t = n === 1 ? 0.5 : idx / (n - 1)
      const rad = ((startDeg + t * (endDeg - startDeg)) * Math.PI) / 180
      const x = cx + rx * Math.cos(rad)
      const y = cy + ry * Math.sin(rad)
      const char = characters[id]
      const info = charInfo[id]
      const flags = info?.flags ?? emptyFlags()
      const aff = affectionFor(info, today, char)
      let ringColor = EDGE_COLORS.neutral
      let badgeText: string | undefined
      if (flags.isLover) {
        ringColor = EDGE_COLORS.lover
        badgeText = '♥'
      } else if (flags.hasCrush) {
        ringColor = EDGE_COLORS.crush
        badgeText = '★'
      } else if (flags.blocked || aff <= -15 || flags.brokenUp > 0) {
        ringColor = EDGE_COLORS.enemy
      } else if (aff > 15) {
        ringColor = EDGE_COLORS.friend
      }
      const first = char?.firstName || id
      const last = char?.lastName || ''
      nodes.push({
        id,
        isPlayer: false,
        name: first,
        fullName: `${first} ${last}`.trim(),
        x,
        y,
        radius: count > 16 ? 19 : 22,
        avatarUrl: avatarUrls[id] ?? null,
        ringColor,
        badgeText
      })
    })
  }

  if (outerCount === 0) {
    placeArc(roster, 290, 220, 215, 168, 12)
  } else {
    placeArc(roster.slice(0, innerCount), 195, 130, 175, 165, 15)
    placeArc(roster.slice(innerCount), 330, 245, 220, 174, 6)
  }

  return nodes
}

function classifyPlayerEdge(flags: CharFlags, aff: number): { kind: EdgeKind; dashed: boolean; arrow?: 'b->a' } {
  if (flags.isLover) return { kind: 'lover', dashed: false }
  if (flags.benefits) return { kind: 'lover', dashed: true }
  if (flags.hasCrush) return { kind: 'crush', dashed: true, arrow: 'b->a' }
  if (flags.blocked || flags.brokenUp > 0 || aff <= -15) return { kind: 'enemy', dashed: false }
  if (aff > 15) return { kind: 'friend', dashed: false }
  return { kind: 'neutral', dashed: false }
}

function classifyNpcEdge(pair: NpcRelationship, a: string, b: string): {
  kind: EdgeKind
  dashed: boolean
  arrow?: 'a->b' | 'b->a' | 'both'
  label: string
} {
  const zone = zoneOf(pair.affinity)
  const hasCheated = Boolean(pair.cheated && Object.keys(pair.cheated).length > 0)
  const aCrush = pair.crush?.includes(a) ?? false
  const bCrush = pair.crush?.includes(b) ?? false
  const arrow: 'a->b' | 'b->a' | 'both' | undefined =
    aCrush && bCrush ? 'both' : aCrush ? 'a->b' : bCrush ? 'b->a' : undefined

  if (pair.dating !== undefined) {
    return { kind: 'lover', dashed: hasCheated, arrow, label: `Dating (${pair.affinity >= 0 ? '+' : ''}${pair.affinity})` }
  }
  if (arrow) {
    return { kind: 'crush', dashed: true, arrow, label: `Crush (${pair.affinity >= 0 ? '+' : ''}${pair.affinity})` }
  }
  if (zone === 'enemies' || hasCheated) {
    return { kind: 'enemy', dashed: hasCheated && zone !== 'enemies', label: `${zone} (${pair.affinity})` }
  }
  if (zone === 'friends') {
    return { kind: 'friend', dashed: false, label: `Friends (+${pair.affinity})` }
  }
  return { kind: 'neutral', dashed: false, label: `Neutral (${pair.affinity >= 0 ? '+' : ''}${pair.affinity})` }
}

function formatEncounter(
  enc: NpcEncounter | undefined,
  names: Readonly<Record<string, string>>
): string | null {
  if (!enc) return null
  const who = (id: string): string => names[id] || id
  switch (enc.kind) {
    case 'class':
      return `Day ${enc.date}: Class ${enc.ref} (${enc.positive ? 'went well' : 'argument'})`
    case 'hangout':
      return `Day ${enc.date}: Hangout at ${enc.ref === 'room' && enc.roomOf ? `${who(enc.roomOf)}'s room` : enc.ref} (${enc.positive ? 'positive' : 'tension'})`
    case 'dorm':
      return `Day ${enc.date}: Dorm ${enc.ref} (${enc.positive ? 'positive' : 'tension'})`
    case 'together':
      return `Day ${enc.date}: Started dating`
    case 'brokeUp':
      return `Day ${enc.date}: Broke up`
    case 'jealous':
      return `Day ${enc.date}: ${who(enc.by)} jealous of ${who(enc.of)}`
    case 'foundOut':
      return `Day ${enc.date}: ${who(enc.by)} caught cheating`
    case 'sided':
      return `Day ${enc.date}: ${who(enc.by)} sided with ${who(enc.of)}`
    case 'turnedDown':
      return `Day ${enc.date}: ${who(enc.by)} turned down confession`
  }
}

function milestonePills(info: CharInfo | undefined): Array<{ label: string; tone?: 'love' | 'crush' | 'friend' | 'enemy' }> {
  const f = info?.flags ?? emptyFlags()
  const out: Array<{ label: string; tone?: 'love' | 'crush' | 'friend' | 'enemy' }> = []
  if (f.hasMet) out.push({ label: 'Met' })
  if (f.gaveContactInfo) out.push({ label: 'Contact Info' })
  if (f.isLover) out.push({ label: info?.datingSince !== undefined ? `Lover (Day ${info.datingSince})` : 'Lover', tone: 'love' })
  if (f.hasCrush) out.push({ label: 'Crush on Player', tone: 'crush' })
  if (f.hasKissed) out.push({ label: 'Kissed', tone: 'love' })
  if (f.hadSex) out.push({ label: 'Intimate', tone: 'love' })
  if (f.benefits) out.push({ label: 'FWB / Benefits', tone: 'love' })
  if (f.harem) out.push({ label: 'Harem Agreed', tone: 'love' })
  if (f.friendZoned) out.push({ label: 'Friendzoned by Player', tone: 'enemy' })
  if (f.friendZonedBy) out.push({ label: 'Friendzoned Player', tone: 'enemy' })
  if (f.brokenUp > 0) out.push({ label: `Broken Up ×${f.brokenUp}`, tone: 'enemy' })
  if (f.blocked) out.push({ label: 'Blocked', tone: 'enemy' })
  if (f.knowsTraits) out.push({ label: 'Traits Known', tone: 'friend' })
  if (f.knowsBackstory) out.push({ label: 'Backstory Known', tone: 'friend' })
  if (f.knowsLoveLife) out.push({ label: 'Love Life Known', tone: 'friend' })
  return out
}

function matchesFilter(edge: GraphEdge, filter: GraphFilter, hasSelection: boolean): boolean {
  if (filter === 'player') return edge.isPlayerEdge
  if (filter === 'romance') return edge.kind === 'lover' || edge.kind === 'crush'
  if (filter === 'friends') return edge.kind === 'friend' || edge.kind === 'lover'
  if (filter === 'drama') {
    return edge.kind === 'enemy' || Boolean(edge.npcPair?.cheated && Object.keys(edge.npcPair.cheated).length > 0) || (edge.playerFlags?.brokenUp ?? 0) > 0
  }
  // In 'all' mode, hide neutral zero-interest links unless a node is focused.
  if (!hasSelection && edge.kind === 'neutral') {
    if (edge.isPlayerEdge) return (edge.playerAffection ?? 0) !== 0 || Boolean(edge.playerFlags?.hasMet)
    return false
  }
  return true
}

function useRosterRecords(chars: readonly string[]): {
  characters: Record<string, Character | undefined>
  charInfo: Record<string, CharInfo | undefined>
  avatarUrls: Record<string, string | undefined>
} {
  const [, setTick] = useState(0)

  useEffect(() => {
    const bump = (): void => setTick((t) => t + 1)
    const unsubs: Array<() => void> = []
    for (const id of chars) {
      unsubs.push(subscribeCharacter(id, bump))
      unsubs.push(subscribeCharacterInfo(id, bump))
      unsubs.push(subscribeProfileImageUrl(id, bump))
    }
    return () => {
      for (const unsub of unsubs) unsub()
    }
  }, [chars])

  const characters: Record<string, Character | undefined> = {}
  const charInfo: Record<string, CharInfo | undefined> = {}
  const avatarUrls: Record<string, string | undefined> = {}
  for (const id of chars) {
    characters[id] = character(id)
    charInfo[id] = characterInfo(id)
    avatarUrls[id] = profileImageUrl(id)
  }
  return { characters, charInfo, avatarUrls }
}

export function RelationshipChartPage(): JSX.Element | null {
  const on = useModOn(MOD_ID)
  const chars = useRosterIds()
  const { characters, charInfo, avatarUrls } = useRosterRecords(chars)
  const npcRelationships = useNpcRelationships() ?? {}
  const date = useClock()?.date ?? 1
  const { readerName } = useGameFacts()
  const playerPic = usePlayerProfilePicture()

  const [filter, setFilter] = useState<GraphFilter>('all')
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)
  const [selectedEdgeKey, setSelectedEdgeKey] = useState<string | null>(null)

  const playerName = readerName || 'You'
  const playerFullName = playerName

  const firstNames = useMemo(() => {
    const map: Record<string, string> = { [PLAYER_ID]: playerName }
    for (const id of chars) map[id] = characters[id]?.firstName || id
    return map
  }, [chars, characters, playerName])

  const nodes = useMemo(
    () => layoutNodes(chars, characters, charInfo, avatarUrls, date, playerName, playerFullName, playerPic),
    [chars, characters, charInfo, avatarUrls, date, playerName, playerFullName, playerPic]
  )

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])

  const allEdges = useMemo<GraphEdge[]>(() => {
    const list: GraphEdge[] = []

    // Player <-> NPC edges
    for (const id of chars) {
      const char = characters[id]
      const info = charInfo[id]
      const flags = info?.flags ?? emptyFlags()
      const aff = affectionFor(info, date, char)
      const { kind, dashed, arrow } = classifyPlayerEdge(flags, aff)
      const tag = relationshipTagOf(flags, aff)
      list.push({
        key: pairKeyOf(PLAYER_ID, id),
        a: PLAYER_ID,
        b: id,
        kind,
        color: EDGE_COLORS[kind],
        dashed,
        arrow,
        strokeWidth: kind === 'lover' ? 2.6 : kind === 'neutral' ? 1.2 : 1.9,
        label: `${tag} (${aff >= 0 ? '+' : ''}${aff})`,
        isPlayerEdge: true,
        playerAffection: aff,
        playerFlags: flags
      })
    }

    // NPC <-> NPC edges
    for (let i = 0; i < chars.length; i++) {
      for (let j = i + 1; j < chars.length; j++) {
        const a = chars[i]
        const b = chars[j]
        const pair = npcRelationships[pairKeyOf(a, b)]
        if (!pair) continue
        const hasDetails =
          pair.affinity !== 0 ||
          pair.dating !== undefined ||
          (pair.crush?.length ?? 0) > 0 ||
          (pair.cheated && Object.keys(pair.cheated).length > 0) ||
          pair.ended !== undefined
        if (!hasDetails) continue
        const cls = classifyNpcEdge(pair, a, b)
        list.push({
          key: pairKeyOf(a, b),
          a,
          b,
          kind: cls.kind,
          color: EDGE_COLORS[cls.kind],
          dashed: cls.dashed,
          arrow: cls.arrow,
          strokeWidth: cls.kind === 'lover' ? 2.5 : cls.kind === 'neutral' ? 1.2 : 1.8,
          label: cls.label,
          isPlayerEdge: false,
          npcPair: pair
        })
      }
    }

    return list
  }, [chars, characters, charInfo, npcRelationships, date])

  const focusNodeId = hoveredNodeId ?? selectedNodeId

  const visibleEdges = useMemo(() => {
    return allEdges.filter((edge) => {
      if (focusNodeId) {
        if (edge.a !== focusNodeId && edge.b !== focusNodeId) return false
        return filter === 'all' || matchesFilter(edge, filter, true)
      }
      return matchesFilter(edge, filter, false)
    })
  }, [allEdges, filter, focusNodeId])

  const connectedToFocus = useMemo(() => {
    if (!focusNodeId) return null
    const set = new Set<string>([focusNodeId])
    for (const e of visibleEdges) {
      set.add(e.a)
      set.add(e.b)
    }
    return set
  }, [focusNodeId, visibleEdges])

  const selectedEdge = useMemo(
    () => (selectedEdgeKey ? allEdges.find((e) => e.key === selectedEdgeKey) ?? null : null),
    [allEdges, selectedEdgeKey]
  )

  const summary = useMemo(() => {
    let lovers = 0
    let crushesOnPlayer = 0
    for (const id of chars) {
      const f = charInfo[id]?.flags
      if (f?.isLover) lovers++
      if (f?.hasCrush) crushesOnPlayer++
    }
    let npcCouples = 0
    let npcCrushes = 0
    let npcFriends = 0
    let npcEnemies = 0
    for (const pair of Object.values(npcRelationships)) {
      if (pair.dating !== undefined) npcCouples++
      if ((pair.crush?.length ?? 0) > 0) npcCrushes++
      const z = zoneOf(pair.affinity)
      if (z === 'friends') npcFriends++
      else if (z === 'enemies') npcEnemies++
    }
    return { lovers, crushesOnPlayer, npcCouples, npcCrushes, npcFriends, npcEnemies }
  }, [chars, charInfo, npcRelationships])

  if (!on) return null

  const activeNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null

  return (
    <section className="vu-rel-chart" aria-label="Relationship Chart">
      <header className="vu-rel-heading">
        <div>
          <span className="vu-rel-label">Campus Social Web · {chars.length} Characters</span>
          <h1>Relationship Chart</h1>
          <p>All player milestones and NPC-to-NPC bonds at a glance.</p>
        </div>
        <span className="vu-rel-seal" aria-hidden="true">
          <RelationshipChartIcon />
        </span>
      </header>

      <div className="vu-rel-body">
        <div className="vu-rel-stage">
          <div className="vu-rel-toolbar">
            <div className="vu-rel-filters" role="group" aria-label="Filter relationships">
              {(
                [
                  ['all', 'All'],
                  ['romance', 'Romance & Crushes'],
                  ['friends', 'Friends'],
                  ['drama', 'Enemies & Drama'],
                  ['player', 'Player Only']
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className="vu-rel-pill"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            {(selectedNodeId || selectedEdgeKey) && (
              <button
                type="button"
                className="vu-rel-pill"
                onClick={() => {
                  setSelectedNodeId(null)
                  setSelectedEdgeKey(null)
                }}
              >
                Clear Focus
              </button>
            )}
          </div>

          <div className="vu-rel-canvas-wrap">
            <svg
              className="vu-rel-svg"
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              preserveAspectRatio="xMidYMid meet"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setSelectedNodeId(null)
                  setSelectedEdgeKey(null)
                }
              }}
            >
              <defs>
                <marker id="vu-rel-arrow-crush" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" style={{ fill: EDGE_COLORS.crush }} />
                </marker>
                {nodes.map((n) => (
                  <clipPath key={`clip-${n.id}`} id={`vu-rel-clip-${n.id}`}>
                    <circle cx={n.x} cy={n.y} r={n.radius - 2} />
                  </clipPath>
                ))}
              </defs>

              {/* Edges */}
              {visibleEdges.map((edge) => {
                const na = nodeMap.get(edge.a)
                const nb = nodeMap.get(edge.b)
                if (!na || !nb) return null

                // Shorten endpoints so arrowheads stop cleanly at node border.
                const dx = nb.x - na.x
                const dy = nb.y - na.y
                const dist = Math.hypot(dx, dy) || 1
                const ux = dx / dist
                const uy = dy / dist
                const x1 = na.x + ux * (na.radius + 2)
                const y1 = na.y + uy * (na.radius + 2)
                const x2 = nb.x - ux * (nb.radius + 2)
                const y2 = nb.y - uy * (nb.radius + 2)

                const isSelectedEdge = selectedEdgeKey === edge.key
                const opacity = isSelectedEdge ? 1 : focusNodeId ? 0.9 : 0.65

                return (
                  <g
                    key={edge.key}
                    className="vu-rel-edge"
                    style={{ opacity }}
                    onClick={(ev) => {
                      ev.stopPropagation()
                      setSelectedEdgeKey(edge.key)
                    }}
                  >
                    <line x1={x1} y1={y1} x2={x2} y2={y2} className="vu-rel-edge-hit" />
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      style={{ stroke: edge.color }}
                      strokeWidth={isSelectedEdge ? edge.strokeWidth + 1.4 : edge.strokeWidth}
                      strokeDasharray={edge.dashed ? '5 4' : undefined}
                      markerEnd={
                        edge.arrow === 'a->b' || edge.arrow === 'both' ? 'url(#vu-rel-arrow-crush)' : undefined
                      }
                      markerStart={
                        edge.arrow === 'b->a' || edge.arrow === 'both' ? 'url(#vu-rel-arrow-crush)' : undefined
                      }
                    />
                    <title>{`${firstNames[edge.a]} ↔ ${firstNames[edge.b]}: ${edge.label}`}</title>
                  </g>
                )
              })}

              {/* Nodes */}
              {nodes.map((node) => {
                const dimmed = connectedToFocus !== null && !connectedToFocus.has(node.id)
                const selected = selectedNodeId === node.id
                return (
                  <g
                    key={node.id}
                    className={`vu-rel-node ${selected ? 'vu-rel-node--selected' : ''}`}
                    style={{ opacity: dimmed ? 0.2 : 1 }}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId((prev) => (prev === node.id ? null : prev))}
                    onClick={(ev) => {
                      ev.stopPropagation()
                      setSelectedEdgeKey(null)
                      setSelectedNodeId((prev) => (prev === node.id ? null : node.id))
                    }}
                  >
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={node.radius}
                      className="vu-rel-node-ring"
                      style={{ stroke: node.ringColor }}
                    />
                    {node.avatarUrl ? (
                      <image
                        href={node.avatarUrl}
                        x={node.x - (node.radius - 2)}
                        y={node.y - (node.radius - 2)}
                        width={(node.radius - 2) * 2}
                        height={(node.radius - 2) * 2}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath={`url(#vu-rel-clip-${node.id})`}
                      />
                    ) : (
                      <text x={node.x} y={node.y + 4} className="vu-rel-node-initials">
                        {node.name.slice(0, 2).toUpperCase()}
                      </text>
                    )}
                    {node.badgeText && (
                      <text x={node.x + node.radius - 2} y={node.y - node.radius + 7} className="vu-rel-node-sub">
                        {node.badgeText}
                      </text>
                    )}
                    <text x={node.x} y={node.y + node.radius + 13} className="vu-rel-node-label">
                      {node.name}
                    </text>
                    <title>{node.fullName}</title>
                  </g>
                )
              })}
            </svg>
          </div>

          <div className="vu-rel-legend">
            <span className="vu-rel-legend-item">
              <span className="vu-rel-swatch" style={{ background: EDGE_COLORS.lover }} /> Lovers / Dating
            </span>
            <span className="vu-rel-legend-item">
              <span className="vu-rel-swatch" style={{ background: EDGE_COLORS.crush }} /> Crush (arrow = holder)
            </span>
            <span className="vu-rel-legend-item">
              <span className="vu-rel-swatch" style={{ background: EDGE_COLORS.friend }} /> Friends
            </span>
            <span className="vu-rel-legend-item">
              <span className="vu-rel-swatch" style={{ background: EDGE_COLORS.neutral }} /> Neutral
            </span>
            <span className="vu-rel-legend-item">
              <span className="vu-rel-swatch" style={{ background: EDGE_COLORS.enemy }} /> Enemies / Breakup / Cheated
            </span>
          </div>
        </div>

        <aside className="vu-rel-inspector" aria-label="Relationship details">
          {selectedEdge && (
            <div className="vu-rel-card">
              <span className="vu-rel-label">Selected Connection</span>
              <h3 className="vu-rel-card-title">
                {firstNames[selectedEdge.a]} ↔ {firstNames[selectedEdge.b]}
              </h3>
              <p className="vu-rel-muted">{selectedEdge.label}</p>
              {selectedEdge.npcPair && (
                <div className="vu-rel-tags">
                  {selectedEdge.npcPair.dating !== undefined && (
                    <span className="vu-rel-tag vu-rel-tag--love">Dating since Day {selectedEdge.npcPair.dating}</span>
                  )}
                  {selectedEdge.npcPair.ended !== undefined && (
                    <span className="vu-rel-tag vu-rel-tag--enemy">Broke up Day {selectedEdge.npcPair.ended}</span>
                  )}
                  {selectedEdge.npcPair.crush?.map((holder) => (
                    <span key={holder} className="vu-rel-tag vu-rel-tag--crush">
                      {firstNames[holder]} crushes
                    </span>
                  ))}
                  {selectedEdge.npcPair.cheated &&
                    Object.entries(selectedEdge.npcPair.cheated).map(([cheater, day]) => (
                      <span key={cheater} className="vu-rel-tag vu-rel-tag--enemy">
                        {firstNames[cheater]} cheated (Day {day})
                      </span>
                    ))}
                </div>
              )}
              {selectedEdge.npcPair?.encounter && (
                <p className="vu-rel-muted">
                  Last event: {formatEncounter(selectedEdge.npcPair.encounter, firstNames)}
                </p>
              )}
              {selectedEdge.isPlayerEdge && (
                <div className="vu-rel-tags">
                  {milestonePills(charInfo[selectedEdge.b]).map((pill) => (
                    <span key={pill.label} className={`vu-rel-tag ${pill.tone ? `vu-rel-tag--${pill.tone}` : ''}`}>
                      {pill.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {!activeNode && (
            <>
              <div className="vu-rel-card">
                <span className="vu-rel-label">Campus Overview</span>
                <p className="vu-rel-muted">Click any portrait or line to inspect milestones, affection, and NPC drama.</p>
                <div className="vu-rel-tags">
                  <span className="vu-rel-tag vu-rel-tag--love">Player Lovers: {summary.lovers}</span>
                  <span className="vu-rel-tag vu-rel-tag--crush">Player Crushes: {summary.crushesOnPlayer}</span>
                  <span className="vu-rel-tag vu-rel-tag--love">NPC Couples: {summary.npcCouples}</span>
                  <span className="vu-rel-tag vu-rel-tag--crush">NPC Crushes: {summary.npcCrushes}</span>
                  <span className="vu-rel-tag vu-rel-tag--friend">NPC Friends: {summary.npcFriends}</span>
                  <span className="vu-rel-tag vu-rel-tag--enemy">NPC Enemies: {summary.npcEnemies}</span>
                </div>
              </div>

              <div className="vu-rel-card">
                <span className="vu-rel-label">Quick Select</span>
                <button type="button" className="vu-rel-row-btn" onClick={() => setSelectedNodeId(PLAYER_ID)}>
                  <span>{playerFullName} (Player)</span>
                  <span className="vu-rel-score">★</span>
                </button>
                {chars.map((id) => {
                  const info = charInfo[id]
                  const aff = affectionFor(info, date, characters[id])
                  const tag = relationshipTagOf(info?.flags ?? emptyFlags(), aff)
                  return (
                    <button key={id} type="button" className="vu-rel-row-btn" onClick={() => setSelectedNodeId(id)}>
                      <span>{firstNames[id]}</span>
                      <span className="vu-rel-score">
                        {tag} ({aff >= 0 ? '+' : ''}{aff})
                      </span>
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {activeNode && activeNode.isPlayer && (
            <div className="vu-rel-card">
              <div className="vu-rel-card-head">
                {activeNode.avatarUrl && <img className="vu-rel-avatar" src={activeNode.avatarUrl} alt="" />}
                <div>
                  <h3 className="vu-rel-card-title">{activeNode.fullName}</h3>
                  <p className="vu-rel-muted">Player Standing · Day {date}</p>
                </div>
              </div>
              {chars.map((id) => {
                const info = charInfo[id]
                const aff = affectionFor(info, date, characters[id])
                const tag = relationshipTagOf(info?.flags ?? emptyFlags(), aff)
                return (
                  <button key={id} type="button" className="vu-rel-row-btn" onClick={() => setSelectedNodeId(id)}>
                    <span>{firstNames[id]}</span>
                    <span className="vu-rel-score">
                      {tag} ({aff >= 0 ? '+' : ''}{aff})
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          {activeNode && !activeNode.isPlayer && (
            <>
              {(() => {
                const id = activeNode.id
                const char = characters[id]
                const info = charInfo[id]
                const flags = info?.flags ?? emptyFlags()
                const aff = affectionFor(info, date, char)
                const disp = DISPOSITION_LABELS[dispositionOf(aff)]
                const tag = relationshipTagOf(flags, aff)
                const pills = milestonePills(info)

                const npcPeers = chars
                  .filter((other) => other !== id)
                  .map((other) => ({ other, pair: npcRelationships[pairKeyOf(id, other)] }))
                  .filter((entry): entry is { other: string; pair: NpcRelationship } => Boolean(entry.pair))
                  .sort((x, y) => Math.abs(y.pair.affinity) - Math.abs(x.pair.affinity))

                return (
                  <>
                    <div className="vu-rel-card">
                      <div className="vu-rel-card-head">
                        {activeNode.avatarUrl && <img className="vu-rel-avatar" src={activeNode.avatarUrl} alt="" />}
                        <div>
                          <h3 className="vu-rel-card-title">{activeNode.fullName}</h3>
                          <p className="vu-rel-muted">
                            {tag} · {disp} ({aff >= 0 ? '+' : ''}{aff})
                          </p>
                        </div>
                      </div>

                      <span className="vu-rel-label">Player ↔ {activeNode.name} Milestones</span>
                      {pills.length > 0 ? (
                        <div className="vu-rel-tags">
                          {pills.map((pill) => (
                            <span key={pill.label} className={`vu-rel-tag ${pill.tone ? `vu-rel-tag--${pill.tone}` : ''}`}>
                              {pill.label}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="vu-rel-muted">No milestones yet.</p>
                      )}

                      {info?.crushHint && (
                        <p className="vu-rel-muted">
                          Crush requirement:{' '}
                          {'met' in info.crushHint
                            ? 'Cleared'
                            : `Needs ${info.crushHint.stat} tier ${info.crushHint.tier}`}
                        </p>
                      )}
                      {info?.brokeUpOn !== undefined && (
                        <p className="vu-rel-muted">
                          Last breakup: Day {info.brokeUpOn}
                          {info.leftFor ? ` (left for ${firstNames[info.leftFor] || info.leftFor})` : ''}
                        </p>
                      )}
                    </div>

                    <div className="vu-rel-card">
                      <span className="vu-rel-label">
                        {activeNode.name} ↔ Other NPCs ({npcPeers.length})
                      </span>
                      {npcPeers.length === 0 ? (
                        <p className="vu-rel-muted">Strangers with everyone else on campus.</p>
                      ) : (
                        npcPeers.map(({ other, pair }) => {
                          const cls = classifyNpcEdge(pair, id, other)
                          const encText = formatEncounter(pair.encounter, firstNames)
                          return (
                            <button
                              key={other}
                              type="button"
                              className="vu-rel-row-btn"
                              style={{ flexDirection: 'column', alignItems: 'stretch', gap: '4px' }}
                              onClick={() => setSelectedNodeId(other)}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                <strong>{firstNames[other]}</strong>
                                <span className="vu-rel-score" style={{ color: EDGE_COLORS[cls.kind] }}>
                                  {cls.label}
                                </span>
                              </div>
                              {encText && <span className="vu-rel-muted">{encText}</span>}
                            </button>
                          )
                        })
                      )}
                    </div>
                  </>
                )
              })()}
            </>
          )}
        </aside>
      </div>
    </section>
  )
}
