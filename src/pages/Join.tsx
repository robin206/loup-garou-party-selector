import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BookOpen, ChevronDown, Eye, EyeOff, Lightbulb, Moon, Skull, Sun, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getCharacterById } from '@/data/characters';
import { getRoleRule, roleSheets } from '@/data/roleSheets';
import { PhoneError, player } from '@/lib/phone/client';
import { groupRoles, roleCards } from '@/lib/phone/party';
import { Camp, PlayerView } from '@/lib/phone/types';
import { useLiveRefresh } from '@/lib/phone/useLiveRefresh';
import { cn } from '@/lib/utils';

const darkInput = 'h-12 text-lg bg-gray-900/80 border-white/15 text-gray-100 placeholder:text-gray-500';
const SHEET_HIDE_MS = 120000;

const CAMPS: Record<Camp, { label: string; className: string }> = {
  village: { label: 'Village', className: 'bg-sky-500/15 text-sky-300' },
  werewolf: { label: 'Loups-garous', className: 'bg-werewolf-accent/15 text-red-300' },
  solo: { label: 'Solitaire', className: 'bg-amber-500/15 text-amber-300' },
};

const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="app-shell"><main className="w-full max-w-md flex-1 px-4 py-8 space-y-5">{children}</main></div>
);

const RuleText: React.FC<{ roleId: string }> = ({ roleId }) => (
  // Texte statique de l'application (characterRules), jamais une saisie de joueur
  <div className="text-sm text-gray-300 leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-2"
    dangerouslySetInnerHTML={{ __html: getRoleRule(roleId) }} />
);

/** Saisie du code, pour ceux dont l'appareil photo ne lit pas le QR code */
const CodeForm = ({ error }: { error?: string }) => {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  return (
    <Shell>
      <form className="glass-card rounded-2xl p-6 space-y-4 mt-10"
        onSubmit={e => { e.preventDefault(); if (code.trim()) navigate(`/rejoindre/${code.trim().toUpperCase()}`); }}>
        <h1 className="text-2xl font-bold">Rejoindre une partie</h1>
        {error && <p role="alert" className="text-amber-300">{error}</p>}
        <label className="block space-y-2">
          <span className="text-gray-300">Code affiché par le meneur</span>
          <Input value={code} onChange={e => setCode(e.target.value)} maxLength={5} autoCapitalize="characters"
            autoComplete="off" className={cn(darkInput, 'uppercase tracking-widest')} />
        </label>
        <Button type="submit" size="lg" className="w-full btn-primary-blood">Continuer</Button>
      </form>
    </Shell>
  );
};

/** Les cartes de la partie. Le prénom n'apparaît que sous les rôles des morts. */
const RolesInPlay = ({ roles, players }: { roles: string[]; players: PlayerView['joueurs'] }) => (
  <section className="glass-card rounded-2xl p-5">
    <h2 className="text-lg font-semibold mb-4">Rôles en jeu</h2>
    {roles.length === 0 && <p className="text-gray-400">Le meneur n'a pas encore choisi les rôles.</p>}
    <ul className="grid grid-cols-3 gap-x-2 gap-y-4">
      {roleCards(roles, players ?? []).map(({ id, deadPlayer }, i) => {
        const role = getCharacterById(id);
        return role && (
          <li key={i} className="flex flex-col items-center text-center min-w-0">
            <span className="relative">
              <img src={role.icon} alt="" className={cn('h-16 w-16 object-contain', deadPlayer && 'grayscale opacity-40')} />
              {deadPlayer && <Skull className="absolute -right-1 -bottom-1 h-6 w-6 rounded-full bg-gray-900 p-1 text-gray-300" aria-hidden="true" />}
            </span>
            <span className={cn('mt-1 text-sm leading-tight', deadPlayer ? 'text-gray-400' : 'text-gray-100')}>{role.name}</span>
            {deadPlayer && <span className="max-w-full break-words text-sm font-semibold text-red-300">{deadPlayer}<span className="sr-only"> (mort)</span></span>}
          </li>
        );
      })}
    </ul>
  </section>
);

const PlayersLeft = ({ players, dealt }: { players: NonNullable<PlayerView['joueurs']>; dealt: boolean }) => {
  const alive = players.filter(j => j.vivant);
  return (
    <section className="glass-card rounded-2xl p-5">
      <h2 className="text-lg font-semibold flex items-center gap-2 mb-3">
        <Users className="h-5 w-5 text-werewolf-accent" /> {dealt ? 'Encore en vie' : 'Joueurs inscrits'}
        <span className="ml-auto text-sm font-normal text-gray-400">{dealt ? `${alive.length} sur ${players.length}` : alive.length}</span>
      </h2>
      <ul className="flex flex-wrap gap-2">
        {alive.map(j => <li key={j.prenom} className="rounded-full border border-white/10 bg-white/5 px-3 py-1">{j.prenom}</li>)}
      </ul>
    </section>
  );
};

/** Règles repliées par défaut, pour garder une page courte */
const RulesAccordion = ({ roles }: { roles: string[] }) => (
  <details className="glass-card rounded-2xl px-5 py-3 group/rules">
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-lg font-semibold [&::-webkit-details-marker]:hidden">
      <BookOpen className="h-5 w-5 text-werewolf-accent" /> Règles des rôles
      <ChevronDown className="ml-auto h-5 w-5 text-gray-400 transition-transform group-open/rules:rotate-180" />
    </summary>
    <ul className="mt-2 divide-y divide-white/10">
      {groupRoles(roles).map(({ id, count }) => {
        const role = getCharacterById(id);
        return role && (
          <li key={id}>
            <details className="py-2">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                <img src={role.icon} alt="" className="h-9 w-9 object-contain" />
                <span className="flex-1 font-medium">{role.name}</span>
                {count > 1 && <span className="text-gray-400 tabular-nums">x {count}</span>}
              </summary>
              <div className="pb-2 pl-12"><RuleText roleId={id} /></div>
            </details>
          </li>
        );
      })}
    </ul>
    <details className="mt-2 border-t border-white/10 pt-2">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium">Comment se joue une partie</summary>
      <div className="space-y-2 pb-2 text-sm text-gray-300">
        <p>La nuit, tout le monde ferme les yeux. Le meneur appelle certains rôles, qui agissent en secret. Les loups-garous choisissent leur victime.</p>
        <p>Le jour, le meneur annonce les morts. Le village débat, puis vote pour éliminer un suspect.</p>
        <p>Le village gagne quand tous les loups-garous sont morts. Les loups-garous gagnent quand ils sont aussi nombreux que les villageois. Les rôles solitaires ont leur propre but.</p>
      </div>
    </details>
  </details>
);

const MyRole = ({ roleId, camp }: { roleId: string; camp: Camp }) => {
  const [held, setHeld] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const role = getCharacterById(roleId);
  const sheet = roleSheets[roleId];

  // La fiche se referme seule si le joueur l'oublie ou quitte la page
  useEffect(() => {
    if (!sheetOpen) return;
    const timer = setTimeout(() => setSheetOpen(false), SHEET_HIDE_MS);
    return () => clearTimeout(timer);
  }, [sheetOpen]);
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') { setHeld(false); setSheetOpen(false); } };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  if (!role) return null;
  const changedSide = role.team !== 'werewolf' && camp === 'werewolf';
  const campTag = <span className={cn('rounded-full px-3 py-1 text-sm font-medium', CAMPS[camp].className)}>{CAMPS[camp].label}</span>;

  return (
    <section className="glass-card rounded-2xl p-5 space-y-4">
      <button type="button" data-keep-color
        className="w-full min-h-56 rounded-xl border border-white/10 bg-black/40 flex flex-col items-center justify-center gap-3 select-none [-webkit-touch-callout:none] touch-none"
        onPointerDown={() => setHeld(true)} onPointerUp={() => setHeld(false)} onPointerLeave={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)} onContextMenu={e => e.preventDefault()}
        onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') setHeld(true); }} onKeyUp={() => setHeld(false)} onBlur={() => setHeld(false)}>
        {held ? (
          <>
            <img src={role.icon} alt="" draggable={false} className="h-24 w-24 object-contain pointer-events-none" />
            <span className="text-2xl font-bold">{role.name}</span>
            {campTag}
          </>
        ) : (
          <>
            <Eye className="h-10 w-10 text-werewolf-accent" />
            <span className="text-xl font-semibold">Ton rôle est prêt</span>
            <span className="text-gray-400">Garde le doigt appuyé pour le voir</span>
          </>
        )}
      </button>

      <Button type="button" size="lg" data-keep-color onClick={() => setSheetOpen(o => !o)}
        className="w-full bg-white/10 border border-white/10 text-gray-100 hover:bg-white/15">
        {sheetOpen ? <><EyeOff className="mr-2 h-5 w-5" /> Cacher ma fiche</> : <><Lightbulb className="mr-2 h-5 w-5" /> Lire ma fiche conseil</>}
      </Button>

      {sheetOpen && (
        <div className="space-y-4" data-testid="fiche">
          <div className="flex items-center gap-3">
            <img src={role.icon} alt="" className="h-14 w-14 object-contain" />
            <div className="space-y-1"><h2 className="text-xl font-bold">{role.name}</h2>{campTag}</div>
          </div>
          {changedSide && (
            <p className="rounded-xl border border-werewolf-accent/40 bg-werewolf-accent/10 px-3 py-2">
              Tu joues maintenant avec les loups-garous. Réveille-toi avec eux la nuit prochaine.
            </p>
          )}
          {sheet && <div><h3 className="font-semibold mb-1">Ton but</h3>
            <p className="text-gray-300">{changedSide ? roleSheets['werewolf'].goal : sheet.goal}</p></div>}
          <div><h3 className="font-semibold mb-1">Ton pouvoir</h3><RuleText roleId={roleId} /></div>
          {sheet && <div><h3 className="font-semibold mb-1">Conseils</h3>
            <ul className="list-disc pl-5 space-y-2 text-gray-300">{sheet.tips.map(t => <li key={t}>{t}</li>)}</ul></div>}
        </div>
      )}
    </section>
  );
};

const Join = () => {
  const { code = '' } = useParams();
  const [view, setView] = useState<PlayerView | null>(null);
  const [error, setError] = useState<PhoneError | null>(null);
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [awake, setAwake] = useState(false);

  const refresh = useCallback(async () => {
    if (!code) return;
    try {
      setView(await player.view(code));
      setError(null);
    } catch (e) {
      setError(e as PhoneError);
    }
  }, [code]);

  useEffect(() => { refresh(); }, [refresh]);
  useLiveRefresh('joueur', view?.id, !!code && error?.code !== 'code_inconnu', refresh);

  const night = view?.statut === 'distribuee' && (view.phase === 'night' || view.phase === 'firstNight');
  useEffect(() => { setAwake(false); }, [night, view?.jour]);

  if (!code) return <CodeForm />;
  if (error?.code === 'code_inconnu') return <CodeForm error={error.message} />;
  if (!view) {
    return <Shell><p role="status" className="text-center text-gray-300 mt-20">{error ? error.message : 'Connexion à la partie...'}</p></Shell>;
  }

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setView(await player.join(code, name));
      setRenaming(false);
      setError(null);
    } catch (err) {
      setError(err as PhoneError);
    } finally {
      setBusy(false);
    }
  };

  const { moi } = view;
  const dealt = view.statut === 'distribuee';

  if (!moi || renaming) {
    return (
      <Shell>
        <form onSubmit={join} className="glass-card rounded-2xl p-6 space-y-4">
          <h1 className="text-2xl font-bold">{renaming ? 'Corriger ton prénom' : 'Rejoindre la partie'}</h1>
          {!moi && dealt && <p className="text-gray-300">La partie a commencé. Inscris-toi pour jouer la suivante.</p>}
          <label className="block space-y-2">
            <span className="text-gray-300">Ton prénom</span>
            <Input value={name} onChange={e => setName(e.target.value)} maxLength={24} autoComplete="given-name" autoFocus className={darkInput} />
          </label>
          {error && <p role="alert" className="text-amber-300">{error.message}</p>}
          <Button type="submit" size="lg" disabled={busy || !name.trim()} className="w-full btn-primary-blood">
            {renaming ? 'Enregistrer' : 'Rejoindre'}
          </Button>
        </form>
        <RolesInPlay roles={view.roles} players={[]} />
        <RulesAccordion roles={view.roles} />
      </Shell>
    );
  }

  // La nuit : écran noir, pour ne pas éclairer le visage du joueur ni trahir son rôle
  if (night && !awake) {
    return (
      <div className="min-h-screen bg-black text-gray-600 flex flex-col items-center justify-center gap-6 px-6 text-center" data-testid="nuit">
        <Moon className="h-10 w-10" />
        <p className="text-lg">Le village dort.{moi.vivant ? ' Ferme les yeux.' : ''}</p>
        <button type="button" className="min-h-11 px-4 text-sm text-gray-600 underline underline-offset-4" onClick={() => setAwake(true)}>Afficher quand même</button>
      </div>
    );
  }

  const players = view.joueurs ?? [];
  const phaseLabel = !dealt ? 'Inscription' : view.phase === 'setup' ? 'Avant la partie' : view.phase === 'firstDay' ? 'Premier jour'
    : view.phase === 'gameEnd' ? 'Partie terminée' : view.phase === 'firstNight' ? 'Première nuit' : `${night ? 'Nuit' : 'Jour'} ${view.jour}`;

  return (
    <Shell>
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold truncate">{moi.prenom}</h1>
          <p className="text-gray-400 flex items-center gap-2">
            {night ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />} {phaseLabel}
          </p>
        </div>
        {!dealt && <Button type="button" variant="ghost" className="text-gray-300 hover:bg-white/10 hover:text-white"
          onClick={() => { setName(moi.prenom); setRenaming(true); }}>Corriger</Button>}
      </header>

      {error && <p role="alert" className="text-sm text-amber-300">{error.message}</p>}
      {!moi.vivant && (
        <div role="status" className="rounded-xl bg-white px-4 py-4 flex items-center gap-4 text-red-600">
          <Skull className="h-10 w-10 shrink-0" aria-hidden="true" />
          <div>
            <p className="text-3xl font-extrabold leading-tight">Tu es mort</p>
            <p className="font-semibold">Garde le silence jusqu'à la fin de la partie.</p>
          </div>
        </div>
      )}

      {dealt && moi.role_id && moi.camp
        ? <MyRole key={view.tirage} roleId={moi.role_id} camp={moi.camp} />
        : <section role="status" className="glass-card rounded-2xl p-6 text-center">
            <p className="text-lg font-semibold">{dealt ? 'La partie est en cours' : 'Tu es inscrit'}</p>
            <p className="text-gray-400">{dealt ? 'Tu joueras la prochaine.' : 'Ton rôle apparaîtra ici après le tirage.'}</p>
          </section>}

      <RolesInPlay roles={view.roles} players={dealt ? players : []} />
      <PlayersLeft players={players} dealt={dealt} />
      <RulesAccordion roles={view.roles} />
    </Shell>
  );
};

export default Join;
