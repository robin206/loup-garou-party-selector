import { CharacterType } from '@/types';
import { getCharacterById } from '@/data/characters';
import type { ProjectorPlayer } from './projector';

export const characterKey = (c: CharacterType) => c.instanceId || c.id;

/** Nom à afficher pour désigner un joueur : son prénom, sinon son personnage (numéroté s'il y en a plusieurs). */
export function playerLabel(character: CharacterType, all: CharacterType[]): string {
  if (character.playerName) return character.playerName;
  const same = all.filter(c => c.id === character.id);
  return same.length > 1 ? `${character.name} ${same.indexOf(character) + 1}` : character.name;
}

/** Le maire est mort et personne ne lui a encore succédé. */
export const isMayorDead = (mayor: string | null, aliveIds: string[]) => !!mayor && !aliveIds.includes(mayor);

/**
 * Joueurs envoyés au projecteur, vu par tout le village. Le camp est celui de la carte d'origine :
 * le passage de l'Enfant sauvage chez les loups doit rester secret (couleur et ordre d'affichage).
 * Le maire n'est pas envoyé non plus : le village le connaît, son macaron révélerait donc son rôle.
 */
export function buildProjectorPlayers(characters: CharacterType[], aliveIds: string[]): ProjectorPlayer[] {
  return characters.map(c => {
    const id = characterKey(c);
    return {
      id,
      name: c.name,
      icon: c.icon,
      playerName: c.playerName,
      team: getCharacterById(c.id)?.team ?? c.team,
      alive: aliveIds.includes(id),
    };
  });
}
