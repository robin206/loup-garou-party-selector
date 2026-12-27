import { describe, it, expect } from 'vitest';
import { buildProjectorPlayers, isMayorDead, playerLabel } from '../players';
import { CharacterType } from '@/types';

const mk = (id: string, team: CharacterType['team'], extra: Partial<CharacterType> = {}): CharacterType => ({
  id, name: id, nameEn: id, icon: '', description: '', team, expansion: 'base', ...extra
});

describe('players', () => {
  it("ne montre pas au projecteur que l'Enfant sauvage a rejoint les loups", () => {
    const before = [mk('wild-child', 'village'), mk('werewolf', 'werewolf')];
    const after = [mk('wild-child', 'werewolf'), mk('werewolf', 'werewolf')];
    const alive = ['wild-child', 'werewolf'];
    expect(buildProjectorPlayers(after, alive, null)).toEqual(buildProjectorPlayers(before, alive, null));
  });

  it('marque un seul maire, par instance', () => {
    const chars = [mk('villager', 'village', { instanceId: 'villager-1' }), mk('villager', 'village', { instanceId: 'villager-2' })];
    expect(buildProjectorPlayers(chars, [], 'villager-2').map(p => p.isMayor)).toEqual([false, true]);
    expect(buildProjectorPlayers(chars, [], null).some(p => p.isMayor)).toBe(false);
  });

  it('signale un maire mort sans successeur', () => {
    expect(isMayorDead(null, [])).toBe(false);
    expect(isMayorDead('seer', ['seer'])).toBe(false);
    expect(isMayorDead('seer', ['witch'])).toBe(true);
  });

  it('nomme un joueur par son prénom, sinon par son personnage numéroté', () => {
    const v1 = mk('villager', 'village', { instanceId: 'villager-1' });
    const v2 = mk('villager', 'village', { instanceId: 'villager-2', playerName: 'Léa' });
    const seer = mk('seer', 'village');
    const all = [v1, v2, seer];
    expect(all.map(c => playerLabel(c, all))).toEqual(['villager 1', 'Léa', 'seer']);
  });
});
