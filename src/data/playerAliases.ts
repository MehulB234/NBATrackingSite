export type PlayerAliasMap = Readonly<Record<string, string>>

export const DEFAULT_PLAYER_ALIASES: PlayerAliasMap = Object.freeze({
  "AD": "Anthony Davis",
  "AJ": "AJ Dybantsa",
  "Dybantsa": "AJ Dybantsa",
  "Acuff": "Darius Acuff Jr.",
  "Adams": "Steven Adams",
  "Ajay": "Ajay Mitchell",
  "Ausar": "Ausar Thompson",
  "Bam": "Bam Adebayo",
  "Bamba": "Mo Bamba",
  "Beringer": "Joan Beringer",
  "Black": "Anthony Black",
  "Booz": "Cameron Boozer",
  "Boozer": "Cameron Boozer",
  "Cade": "Cade Cunningham",
  "Castle": "Stephon Castle",
  "Chet": "Chet Holmgren",
  "Clingan": "Donovan Clingan",
  "Da Silva": "Tristan da Silva",
  "Davion": "Davion Mitchell",
  "Duren": "Jalen Duren",
  "Eason": "Tari Eason",
  "Embiid": "Joel Embiid",
  "Flagg": "Cooper Flagg",
  "Flemings": "Kingston Flemings",
  "Kingston": "Kingston Flemings",
  "Franz": "Franz Wagner",
  "Giannis": "Giannis Antetokounmpo",
  "Giddey": "Josh Giddey",
  "Gobert": "Rudy Gobert",
  "Grimes": "Quentin Grimes",
  "Harper": "Dylan Harper",
  "Hendricks": "Taylor Hendricks",
  "Herro": "Tyler Herro",
  "Hield": "Buddy Hield",
  "Huerter": "Kevin Huerter",
  "IHart": "Isaiah Hartenstein",
  "Ingram": "Brandon Ingram",
  "Jaime": "Jaime Jaquez Jr.",
  "Jenkins": "Daniss Jenkins",
  "Joe": "Isaiah Joe",
  "Jrue": "Jrue Holiday",
  "Kenrich": "Kenrich Williams",
  "Kessler": "Walker Kessler",
  "Lamelo": "LaMelo Ball",
  "Lebron": "LeBron James",
  "MPJ": "Michael Porter Jr.",
  "Maluach": "Khaman Maluach",
  "Mamu": "Sandro Mamukelashvili",
  "Matkovic": "Karlo Matković",
  "Maxey": "Tyrese Maxey",
  "McDaniels": "Jaden McDaniels",
  "Mcbride": "Miles McBride",
  "Meleek": "Meleek Thomas",
  "Mitchell": "Donovan Mitchell",
  "Monk": "Malik Monk",
  "Moussa": "Moussa Diabate",
  "Murphy": "Trey Murphy III",
  "Nembhard": "Andrew Nembhard",
  "Norm": "Norman Powell",
  "PG": "Paul George",
  "PJ": "PJ Washington",
  "Podz": "Brandin Podziemski",
  "Pritchard": "Payton Pritchard",
  "QJack": "Quenton Jackson",
  "Queta": "Neemias Queta",
  "Quickley": "Immanuel Quickley",
  "Reaves": "Austin Reaves",
  "Reed": "Reed Sheppard",
  "Risacher": "Zaccharie Risacher",
  "Robinson": "Duncan Robinson",
  "Rui": "Rui Hachimura",
  "Sabonis": "Domantas Sabonis",
  "Sexton": "Collin Sexton",
  "Sharpe": "Day'Ron Sharpe",
  "Shead": "Jamal Shead",
  "Siakam": "Pascal Siakam",
  "Spencer": "Cam Spencer",
  "Stirtz": "Bennett Stirtz",
  "TSJ": "Terrence Shannon Jr.",
  "Tatum": "Jayson Tatum",
  "Trae": "Trae Young",
  "Wagler": "Keaton Wagler",
  "White": "Derrick White",
  "Wolf": "Danny Wolf",
  "Zion": "Zion Williamson",
  "Brandon Williams": "Brandon Williams",
  "Caleb Wilson": "Caleb Wilson",
  "Coby White": "Coby White",
  "Darryn Peterson": "Darryn Peterson",
  "Jalen Smith": "Jalen Smith",
  "Kyshawn George": "Kyshawn George",
  "Sion James": "Sion James"
})

export function normalizeAliasKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

export function mergePlayerAliases(
  savedAliases: PlayerAliasMap,
  defaultAliases: PlayerAliasMap = DEFAULT_PLAYER_ALIASES,
): PlayerAliasMap {
  const merged = new Map<string, { alias: string; canonicalName: string }>()
  for (const [alias, canonicalName] of Object.entries(defaultAliases)) {
    merged.set(normalizeAliasKey(alias), { alias, canonicalName })
  }
  for (const [alias, canonicalName] of Object.entries(savedAliases)) {
    merged.set(normalizeAliasKey(alias), { alias, canonicalName })
  }
  return Object.fromEntries([...merged.values()].map(({ alias, canonicalName }) => [alias, canonicalName]))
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
