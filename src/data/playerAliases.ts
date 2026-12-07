export type PlayerAliasMap = Readonly<Record<string, string>>

export const DEFAULT_PLAYER_ALIASES: PlayerAliasMap = Object.freeze({
  PG: 'Paul George',
  Franz: 'Franz Wagner',
  AD: 'Anthony Davis',
  PJ: 'PJ Washington',
  IHart: 'Isaiah Hartenstein',
  Quickley: 'Immanuel Quickley',
})

export function normalizeAliasKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

export function resolvePlayerAlias(
  originalName: string | null | undefined,
  aliases: PlayerAliasMap = DEFAULT_PLAYER_ALIASES,
): string | null {
  if (!originalName?.trim()) return null

  const key = normalizeAliasKey(originalName)
  for (const [alias, canonicalName] of Object.entries(aliases)) {
    if (normalizeAliasKey(alias) === key) return canonicalName.trim()
    if (normalizeAliasKey(canonicalName) === key) return canonicalName.trim()
  }
  return null
}
