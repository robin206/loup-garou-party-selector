import { CharacterType, GamePhase } from '@/types';
import { assignPlayersToRoles } from '@/lib/randomAssignment';
import { Attribution, Camp, HostPlayer, HostView } from './types';

/** Lien entre la partie de l'application et la partie en ligne, gardé sur l'appareil du meneur. */
export interface PartyLink {
  id: string;
  /** instance du personnage vers prénom, au dernier tirage. Vide tant que rien n'est distribué. */
  dealt: Record<string, string>;
}
const LINK_KEY = 'werewolf-phone-party';

export function loadLink(): PartyLink | null {
  try {
    const link = JSON.parse(localStorage.getItem(LINK_KEY) || 'null');
    return link?.id ? { id: link.id, dealt: link.dealt ?? {} } : null;
  } catch {
    return null;
  }
}
export function saveLink(link: PartyLink | null) {
  if (link) localStorage.setItem(LINK_KEY, JSON.stringify(link));
  else localStorage.removeItem(LINK_KEY);
}

const instanceOf = (c: CharacterType) => c.instanceId || c.id;

/**
 * Vrai si la partie affichée est bien celle distribuée sur les téléphones.
 * Évite d'envoyer l'état d'une nouvelle partie sur les rôles de la précédente.
 */
export function isDealtGame(link: PartyLink | null, characters: CharacterType[]): boolean {
  if (!link || characters.length === 0) return false;
  return Object.keys(link.dealt).length === characters.length
    && characters.every(c => !!c.playerName && link.dealt[instanceOf(c)] === c.playerName);
}

export function drawRoles(characters: CharacterType[], players: HostPlayer[], random?: () => number) {
  const assigned = assignPlayersToRoles(characters, players.map(p => p.prenom), random);
  const attributions: Attribution[] = assigned.map(c => ({
    joueur_id: players.find(p => p.prenom === c.playerName)!.id,
    instance_id: instanceOf(c),
    role_id: c.id,
    camp: c.team,
  }));
  return { assigned, attributions, dealt: Object.fromEntries(assigned.map(c => [instanceOf(c), c.playerName!])) };
}

/** État envoyé aux téléphones. La nuit, morts et changements de camp attendent le matin. */
export function buildPublicState(phase: GamePhase, aliveIds: string[], characters: CharacterType[]) {
  if (phase === 'night' || phase === 'firstNight') return { morts: null, camps: null };
  return {
    morts: characters.map(instanceOf).filter(id => !aliveIds.includes(id)),
    camps: Object.fromEntries(characters.map(c => [instanceOf(c), c.team])) as Record<string, Camp>,
  };
}

/** Rôles en jeu regroupés avec leur nombre, dans l'ordre de première apparition. */
export function groupRoles(roles: string[]): { id: string; count: number }[] {
  const counts = new Map<string, number>();
  roles.forEach(id => counts.set(id, (counts.get(id) ?? 0) + 1));
  return [...counts].map(([id, count]) => ({ id, count }));
}

/** Une carte par rôle en jeu, avec le prénom de son joueur seulement s'il est mort. */
export function roleCards(roles: string[], players: { prenom: string; vivant: boolean; role_id?: string | null }[]) {
  const dead = players.filter(p => !p.vivant && p.role_id);
  return [...roles].sort((a, b) => roles.indexOf(a) - roles.indexOf(b)).map(id => {
    const i = dead.findIndex(p => p.role_id === id);
    return { id, deadPlayer: i >= 0 ? dead.splice(i, 1)[0].prenom : null };
  });
}

/** Joueurs à prévenir à l'oral, avec leur rôle. */
export const playersToTell = (view: HostView) => view.joueurs.filter(p => !p.telephone && p.role_id);
