declare module '@vx/modkit/shared' {
  export interface CharFlags {
    hasMet?: boolean
    hasCrush?: boolean
    isLover?: boolean
    benefits?: boolean
    blocked?: boolean
    brokenUp: number
    [key: string]: unknown
  }

  export interface Character {
    id?: string
    firstName?: string
    lastName?: string
    [key: string]: unknown
  }

  export interface CharInfo {
    flags?: CharFlags
    crushHint?: { met: true } | { stat: string; tier: number }
    brokeUpOn?: number
    leftFor?: string
    [key: string]: unknown
  }

  export type NpcEncounter =
    | { date: number; kind: 'class' | 'dorm'; ref: string; positive: boolean }
    | { date: number; kind: 'hangout'; ref: string; positive: boolean; roomOf?: string }
    | { date: number; kind: 'together' | 'brokeUp' }
    | { date: number; kind: 'jealous' | 'foundOut' | 'sided'; by: string; of: string }
    | { date: number; kind: 'turnedDown'; by: string }

  export interface NpcRelationship {
    affinity: number
    encounter?: NpcEncounter
    crush?: string[]
    crushAsked?: string[]
    dating?: number
    ended?: number
    cheated?: Record<string, number>
  }

  export type NpcRelationshipMap = Record<string, NpcRelationship>
  export type Disposition = 'devoted' | 'trusted' | 'friendly' | 'neutral' | 'annoyed' | 'hostile'
  export type NpcZone = 'friends' | 'neutral' | 'enemies'

  export function affectionFor(info: CharInfo | undefined, today: number, char?: Character): number
  export function dispositionOf(affection: number): Disposition
  export function emptyFlags(): CharFlags
  export function relationshipTagOf(flags: CharFlags, affection: number): string
  export function npcPairOf(map: NpcRelationshipMap | undefined, a: string, b: string): NpcRelationship | undefined
  export function zoneOf(affinity: number): NpcZone
  export function fullNameOf(char: Character | undefined): string
}

declare module '@vx/modkit/renderer' {
  import type { ComponentType } from 'react'
  import type { Character, CharInfo, NpcRelationshipMap } from '@vx/modkit/shared'

  export interface BunnyboardPage {
    id: string
    word: string
    Mark: ComponentType
    Page: ComponentType
  }

  export function registerHooks(modId: string, hooks: { bunnyboardPage?: BunnyboardPage }): void
  export function useModOn(modId: string): boolean
  export function useRosterIds(options?: { alumni?: boolean }): readonly string[]
  export function character(id: string): Readonly<Character> | undefined
  export function subscribeCharacter(id: string, onChange: () => void): () => void
  export function characterInfo(id: string): Readonly<CharInfo> | undefined
  export function subscribeCharacterInfo(id: string, onChange: () => void): () => void
  export function useNpcRelationships(): Readonly<NpcRelationshipMap> | undefined
  export function useClock(): Readonly<{ date: number; time: string; season: string }> | undefined
  export function useGameFacts(): { playthroughId: string | null; readerName: string }
  export function usePlayerProfilePicture(): string | null
  export function profileImageUrl(id: string): string | undefined
  export function subscribeProfileImageUrl(id: string, onChange: () => void): () => void
}
