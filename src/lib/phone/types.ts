import { GamePhase } from '@/types';

export type Camp = 'village' | 'werewolf' | 'solo';
export type PartyStatus = 'inscription' | 'distribuee';

/** Ce que voit le meneur */
export interface HostPlayer {
  id: string;
  prenom: string;
  telephone: boolean;
  instance_id: string | null;
  role_id: string | null;
}
export interface HostView {
  id: string;
  code: string;
  statut: PartyStatus;
  roles: string[];
  tirage: number;
  joueurs: HostPlayer[];
}

/** Ce que voit un joueur : son rôle et jamais celui des autres */
export interface PlayerView {
  id?: string;
  code: string;
  statut: PartyStatus;
  roles: string[];
  phase?: GamePhase;
  jour?: number;
  tirage?: number;
  /** role_id n'est donné par la base que pour les morts */
  joueurs?: { prenom: string; vivant: boolean; role_id?: string | null }[];
  moi: { prenom: string; vivant: boolean; role_id: string | null; camp: Camp | null } | null;
}

export interface Attribution {
  joueur_id: string;
  instance_id: string;
  role_id: string;
  camp: Camp;
}
