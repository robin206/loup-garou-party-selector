import { useEffect, useRef } from 'react';
import { getClient } from './client';

const POLL_LIVE_MS = 30000;
const POLL_FALLBACK_MS = 5000;

/**
 * Appelle refresh à chaque signal de la partie. Le direct peut tomber (téléphone en veille, réseau),
 * donc on relit aussi à intervalle régulier et au retour sur la page.
 */
export function useLiveRefresh(who: 'meneur' | 'joueur', partyId: string | undefined, enabled: boolean, refresh: () => void) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    if (!enabled) return;
    let live = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = () => {
      timer = setTimeout(() => {
        if (document.visibilityState === 'visible') refreshRef.current();
        loop();
      }, live ? POLL_LIVE_MS : POLL_FALLBACK_MS);
    };
    loop();
    const onVisible = () => { if (document.visibilityState === 'visible') refreshRef.current(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);

    const client = getClient(who);
    const channel = partyId
      ? client.channel(`partie:${partyId}`, { config: { private: true } })
          .on('broadcast', { event: 'maj' }, () => refreshRef.current())
          .subscribe(status => { live = status === 'SUBSCRIBED'; })
      : null;

    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
      if (channel) client.removeChannel(channel);
    };
  }, [who, partyId, enabled]);
}
