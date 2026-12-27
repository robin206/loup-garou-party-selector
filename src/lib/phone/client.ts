import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Attribution, HostView, PlayerView } from './types';

// La clé « publishable » est faite pour être publique : les droits sont tenus par la base
// (voir supabase/migrations). Ne jamais mettre ici la clé « secret » ou « service_role ».
const URL = import.meta.env.VITE_SUPABASE_URL || 'https://rvchpmemdhagymraktjo.supabase.co';
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_jCO6yfUgWjHEqSbvf3n1jg_UWwRZgJO';

// Deux sessions séparées : le meneur peut tester la page joueur dans le même navigateur.
const clients: Partial<Record<'meneur' | 'joueur', SupabaseClient>> = {};
export function getClient(who: 'meneur' | 'joueur'): SupabaseClient {
  return clients[who] ??= createClient(URL, KEY, {
    auth: { storageKey: `loup-garou-${who}`, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
}

const MESSAGES: Record<string, string> = {
  pas_meneur: "Ce compte n'est pas déclaré comme meneur dans la base.",
  partie_introuvable: "Cette partie n'existe plus.",
  code_inconnu: 'Aucune partie ne correspond à ce code.',
  prenom_pris: 'Ce prénom est déjà pris. Ajoute une initiale.',
  prenom_vide: 'Écris ton prénom.',
  partie_pleine: 'La partie est pleine.',
  liste_changee: 'La liste des joueurs vient de changer. Vérifie-la puis relance le tirage.',
  'Invalid login credentials': 'Adresse e-mail ou mot de passe incorrect.',
  'Anonymous sign-ins are disabled': "Les connexions anonymes ne sont pas activées dans Supabase.",
  'rate limit': 'Trop de connexions en peu de temps depuis ce réseau. Réessaie en 4G.',
};

export class PhoneError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

function toPhoneError(error: { message?: string }): PhoneError {
  const raw = error.message ?? '';
  const code = Object.keys(MESSAGES).find(key => raw.includes(key));
  return code
    ? new PhoneError(code, MESSAGES[code])
    : new PhoneError('reseau', 'La base ne répond pas. Vérifie ta connexion.');
}

async function call<T>(who: 'meneur' | 'joueur', fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getClient(who).rpc(fn, args);
  if (error) {
    console.error(`${fn} :`, error.message);
    throw toPhoneError(error);
  }
  return data as T;
}

export const host = {
  async isSignedIn() {
    return !!(await getClient('meneur').auth.getSession()).data.session;
  },
  async signIn(email: string, password: string) {
    const { error } = await getClient('meneur').auth.signInWithPassword({ email, password });
    if (error) throw toPhoneError(error);
  },
  view: (partie: string) => call<HostView>('meneur', 'lg_vue_meneur', { p_partie: partie }),
  create: (roles: string[]) => call<HostView>('meneur', 'lg_creer_partie', { p_roles: roles }),
  reopen: (partie: string, roles: string[]) =>
    call<HostView>('meneur', 'lg_ouvrir_inscription', { p_partie: partie, p_roles: roles }),
  addPlayer: (partie: string, prenom: string) =>
    call<HostView>('meneur', 'lg_ajouter_joueur', { p_partie: partie, p_prenom: prenom }),
  removePlayer: (partie: string, joueur: string) =>
    call<HostView>('meneur', 'lg_retirer_joueur', { p_partie: partie, p_joueur: joueur }),
  deal: (partie: string, attributions: Attribution[]) =>
    call<HostView>('meneur', 'lg_distribuer', { p_partie: partie, p_attributions: attributions }),
  publish: (partie: string, phase: string, jour: number, morts: string[] | null, camps: Record<string, string> | null) =>
    call<void>('meneur', 'lg_publier_etat', { p_partie: partie, p_phase: phase, p_jour: jour, p_morts: morts, p_camps: camps }),
};

let signingIn: Promise<void> | null = null;
/** Donne une identité anonyme au téléphone, une seule fois même si deux appels se croisent. */
function ensurePlayer(): Promise<void> {
  return signingIn ??= (async () => {
    const { auth } = getClient('joueur');
    if ((await auth.getSession()).data.session) return;
    const { error } = await auth.signInAnonymously();
    if (error) throw toPhoneError(error);
  })().catch(e => { signingIn = null; throw e; });
}

export const player = {
  async view(code: string) {
    await ensurePlayer();
    return call<PlayerView>('joueur', 'lg_vue_joueur', { p_code: code });
  },
  async join(code: string, prenom: string) {
    await ensurePlayer();
    return call<PlayerView>('joueur', 'lg_rejoindre', { p_code: code, p_prenom: prenom });
  },
};
