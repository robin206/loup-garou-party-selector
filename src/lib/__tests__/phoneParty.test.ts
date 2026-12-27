import { describe, it, expect } from 'vitest';
import { CharacterType } from '@/types';
import { allCharacters } from '@/data/characters';
import { characterRules } from '@/data/characterRules';
import { roleSheets } from '@/data/roleSheets';
import { countPlayers, countPlayersByRole } from '../expandRoles';
import { buildPublicState, drawRoles, groupRoles, isDealtGame, roleCards } from '../phone/party';

const char = (id: string, team: CharacterType['team'] = 'village', instanceId = id): CharacterType =>
  ({ id, instanceId, name: id, nameEn: id, icon: '', description: '', team, expansion: 'base' });
const chars = [char('werewolf', 'werewolf'), char('seer'), char('villager')];
const players = ['Léa', 'Tom', 'Zoé'].map((prenom, i) => ({ id: `j${i}`, prenom, telephone: i > 0, instance_id: null, role_id: null }));

describe('partie par téléphone', () => {
  it('donne un rôle différent à chaque joueur', () => {
    const { attributions, assigned, dealt } = drawRoles(chars, players);
    expect(new Set(attributions.map(a => a.joueur_id)).size).toBe(3);
    expect(new Set(attributions.map(a => a.instance_id)).size).toBe(3);
    expect(isDealtGame({ id: 'p', dealt }, assigned)).toBe(true);
  });

  it("ne reconnaît pas une nouvelle partie comme la partie distribuée", () => {
    const { dealt } = drawRoles(chars, players);
    expect(isDealtGame({ id: 'p', dealt }, chars)).toBe(false);
    expect(isDealtGame({ id: 'p', dealt: {} }, chars)).toBe(false);
    expect(isDealtGame(null, chars)).toBe(false);
  });

  it('garde les morts et les changements de camp secrets la nuit', () => {
    expect(buildPublicState('night', ['seer'], chars)).toEqual({ morts: null, camps: null });
    expect(buildPublicState('firstNight', [], chars)).toEqual({ morts: null, camps: null });
    expect(buildPublicState('day', ['seer', 'villager'], chars).morts).toEqual(['werewolf']);
  });

  it('regroupe les rôles en jeu', () => {
    expect(groupRoles(['werewolf', 'seer', 'werewolf'])).toEqual([{ id: 'werewolf', count: 2 }, { id: 'seer', count: 1 }]);
  });

  it('met le prénom sous une seule carte du rôle, et seulement pour un mort', () => {
    const cards = roleCards(['werewolf', 'seer', 'werewolf'], [
      { prenom: 'Tom', vivant: false, role_id: 'werewolf' }, { prenom: 'Léa', vivant: true },
    ]);
    expect(cards).toEqual([{ id: 'werewolf', deadPlayer: 'Tom' }, { id: 'werewolf', deadPlayer: null }, { id: 'seer', deadPlayer: null }]);
  });

  it('compte trois frères et deux sœurs, sans multiplier un compte déjà fait à la main', () => {
    expect(countPlayers(['three-brothers', 'two-sisters', 'werewolf'])).toBe(6);
    expect(countPlayersByRole(['three-brothers', 'three-brothers', 'three-brothers'])['three-brothers']).toBe(3);
  });

  it('a une fiche pour chaque personnage, reliée à une règle existante', () => {
    const ruleIds = characterRules.map(r => r.id);
    allCharacters.forEach(c => {
      expect(roleSheets[c.id], c.id).toBeDefined();
      if (roleSheets[c.id].rule) expect(ruleIds).toContain(roleSheets[c.id].rule);
    });
  });
});
