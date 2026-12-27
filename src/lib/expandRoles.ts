/**
 * Cartes qui représentent plusieurs joueurs : une seule carte « 3 frères » choisie dans la
 * préparation donne trois joueurs. Si le meneur a déjà mis plusieurs exemplaires, on garde son compte.
 */
const PLAYERS_PER_CARD: Record<string, number> = { 'three-brothers': 3, 'two-sisters': 2 };

/** Nombre de joueurs pour chaque rôle choisi. */
export function countPlayersByRole(selectedIds: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  selectedIds.forEach(id => { counts[id] = (counts[id] || 0) + 1; });
  Object.entries(PLAYERS_PER_CARD).forEach(([id, size]) => {
    if (counts[id] === 1) counts[id] = size;
  });
  return counts;
}

export function countPlayers(selectedIds: readonly string[]): number {
  return Object.values(countPlayersByRole(selectedIds)).reduce((sum, n) => sum + n, 0);
}
