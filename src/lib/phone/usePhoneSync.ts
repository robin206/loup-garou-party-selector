import { useEffect, useRef } from 'react';
import { CharacterType, GamePhase } from '@/types';
import { buildPublicState, isDealtGame, PartyLink } from './party';

const RETRY_MS = 8000;
/** Une mort révèle le rôle : ce délai laisse au meneur le temps d'annuler une erreur de clic. */
const UNDO_MS = 3000;

/** Envoie la phase, les morts et les changements de camp aux téléphones après chaque action du meneur. */
export function usePhoneSync(
  link: PartyLink | null, phase: GamePhase, dayCount: number, aliveIds: string[], characters: CharacterType[]
) {
  const active = isDealtGame(link, characters);
  const partyId = active ? link!.id : null;
  const state = partyId ? JSON.stringify(buildPublicState(phase, aliveIds, characters)) : '';

  const lastPhase = useRef<GamePhase | null>(null);

  useEffect(() => {
    if (!partyId) return;
    const delay = lastPhase.current === phase ? UNDO_MS : 300;
    lastPhase.current = phase;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const send = async () => {
      try {
        const { host } = await import('./client');
        if (cancelled) return;
        const { morts, camps } = JSON.parse(state);
        await host.publish(partyId, phase, dayCount, morts, camps);
      } catch (e) {
        const gone = (e as { code?: string }).code === 'partie_introuvable';
        if (!cancelled && !gone) timer = setTimeout(send, RETRY_MS);
      }
    };
    timer = setTimeout(send, delay);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [partyId, phase, dayCount, state]);

  return active;
}
