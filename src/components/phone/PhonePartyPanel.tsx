import React, { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, Check, Shuffle, Smartphone, UserPlus, Volume2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CharacterType } from '@/types';
import { getCharacterById } from '@/data/characters';
import { addPlayers } from '@/lib/playerRoster';
import { describeGap } from '@/lib/randomAssignment';
import { host, PhoneError } from '@/lib/phone/client';
import { drawRoles, PartyLink, playersToTell } from '@/lib/phone/party';
import { HostView } from '@/lib/phone/types';
import { useLiveRefresh } from '@/lib/phone/useLiveRefresh';
import { cn } from '@/lib/utils';

interface PhonePartyPanelProps {
  characters: CharacterType[];
  link: PartyLink | null;
  /** Vrai si la partie affichée est celle déjà distribuée sur les téléphones */
  dealtGame: boolean;
  onLinkChange: (link: PartyLink | null) => void;
  onDealt: (characters: CharacterType[]) => void;
  onClose: () => void;
}

const darkInput = 'bg-gray-900/80 border-white/15 text-gray-100 placeholder:text-gray-500';
const isLocalhost = ['localhost', '127.0.0.1'].includes(window.location.hostname);

const SignIn = ({ onDone }: { onDone: () => void }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try { await host.signIn(email, password); onDone(); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-gray-300">Connecte-toi avec ton compte de meneur. L'appareil s'en souviendra.</p>
      <Input type="email" autoComplete="username" aria-label="Adresse e-mail" placeholder="Adresse e-mail" value={email} onChange={e => setEmail(e.target.value)} className={darkInput} />
      <Input type="password" autoComplete="current-password" aria-label="Mot de passe" placeholder="Mot de passe" value={password} onChange={e => setPassword(e.target.value)} className={darkInput} />
      {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
      <Button type="submit" data-keep-color disabled={busy || !email || !password} className="w-full btn-primary-blood">Se connecter</Button>
    </form>
  );
};

/** Bloc « Partie par téléphone » de l'écran de préparation : QR code, inscrits, tirage et rôles à souffler. */
const PhonePartyPanel: React.FC<PhonePartyPanelProps> = ({ characters, link, dealtGame, onLinkChange, onDealt, onClose }) => {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [view, setView] = useState<HostView | null>(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [told, setTold] = useState<string[]>([]);
  const roleIds = characters.map(c => c.id);
  const rolesKey = roleIds.join(',');

  useEffect(() => { host.isSignedIn().then(setSignedIn); }, []);

  const run = useCallback(async (action: () => Promise<HostView>) => {
    setBusy(true);
    try {
      const next = await action();
      setView(next);
      setError('');
      return next;
    } catch (e) {
      const err = e as PhoneError;
      if (err.code === 'partie_introuvable') { onLinkChange(null); setView(null); }
      setError(err.message);
      return null;
    } finally {
      setBusy(false);
    }
  }, [onLinkChange]);

  // Une partie en ligne existe déjà : on la relit, ou on la rouvre si les rôles affichés sont nouveaux.
  const partyId = link?.id;
  const preparedFor = useRef('');
  useEffect(() => {
    if (!signedIn || !partyId) return;
    const key = `${partyId}|${rolesKey}|${dealtGame}`;
    if (preparedFor.current === key) return;
    preparedFor.current = key;
    run(() => dealtGame ? host.view(partyId) : host.reopen(partyId, rolesKey.split(',')));
  }, [signedIn, partyId, rolesKey, dealtGame, run]);

  const refresh = useCallback(() => {
    if (partyId) host.view(partyId).then(v => { setView(v); setError(''); }).catch((e: Error) => setError(e.message));
  }, [partyId]);
  useLiveRefresh('meneur', partyId, !!signedIn && !!partyId, refresh);

  const open = async () => {
    const created = await run(() => host.create(roleIds));
    if (created) {
      preparedFor.current = `${created.id}|${rolesKey}|false`;
      onLinkChange({ id: created.id, dealt: {} });
    }
  };

  const add = async () => {
    if (!partyId) return;
    for (const name of addPlayers([], draft)) {
      if (!await run(() => host.addPlayer(partyId, name))) return;
    }
    setDraft('');
  };

  const deal = async () => {
    if (!view) return;
    const { assigned, attributions, dealt } = drawRoles(characters, view.joueurs);
    const next = await run(() => host.deal(view.id, attributions));
    if (!next) { refresh(); return; }
    preparedFor.current = `${view.id}|${rolesKey}|true`;
    setTold([]);
    onLinkChange({ id: view.id, dealt });
    onDealt(assigned);
  };

  const joinUrl = view ? `${window.location.origin}/rejoindre/${view.code}` : '';
  const gap = view ? describeGap(view.joueurs.length, characters.length) : null;
  const toTell = view && dealtGame ? playersToTell(view) : [];

  return (
    <section id="partie-telephone" className="glass-card rounded-2xl p-5 space-y-4 scroll-mt-24">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-gray-100 flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-werewolf-accent" /> Partie par téléphone
        </h3>
        {view && (
          <span className={cn('ml-auto rounded-full px-3 py-1 text-sm font-medium', gap ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300')}>
            {view.joueurs.length} joueur{view.joueurs.length > 1 ? 's' : ''} / {characters.length} rôle{characters.length > 1 ? 's' : ''}
          </span>
        )}
        {!dealtGame && (
          <button type="button" data-keep-color onClick={onClose} className="rounded-full p-1 text-gray-400 hover:text-gray-100" aria-label="Masquer la partie par téléphone">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" /><span>{error}</span>
        </div>
      )}

      {signedIn === false && <SignIn onDone={() => setSignedIn(true)} />}

      {signedIn && !partyId && (
        <Button type="button" data-keep-color onClick={open} disabled={busy} className="w-full btn-primary-blood">Ouvrir l'inscription</Button>
      )}

      {view && partyId && (
        <>
          <div className="flex flex-col items-center gap-2">
            <div className="rounded-xl bg-white p-3"><QRCodeSVG value={joinUrl} size={208} title="QR code pour rejoindre la partie" /></div>
            <p className="text-3xl font-bold tracking-[0.3em] pl-[0.3em]">{view.code}</p>
            <p className="text-sm text-gray-400 text-center break-all">{joinUrl}</p>
            {isLocalhost && (
              <p className="text-sm text-amber-300 text-center">
                Les téléphones ne peuvent pas ouvrir « {window.location.hostname} ». Ouvre l'application avec l'adresse « Network » affichée par npm run dev.
              </p>
            )}
          </div>

          <ul className="flex flex-wrap gap-2" aria-label="Joueurs inscrits">
            {view.joueurs.map(p => (
              <li key={p.id} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-gray-800/80 pl-3 text-sm">
                {p.telephone
                  ? <Smartphone className="h-3.5 w-3.5 text-emerald-300" aria-label="Avec téléphone" />
                  : <Volume2 className="h-3.5 w-3.5 text-amber-300" aria-label="Sans téléphone" />}
                {p.prenom}
                <button type="button" data-keep-color disabled={busy} className="p-2 text-gray-400 hover:text-werewolf-accent"
                  onClick={() => run(() => host.removePlayer(partyId, p.id))} aria-label={`Retirer ${p.prenom}`}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          {view.joueurs.length === 0 && <p className="text-sm text-gray-400">Les prénoms apparaissent ici dès qu'un joueur s'inscrit.</p>}

          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); add(); }}>
            <Input value={draft} onChange={e => setDraft(e.target.value)} aria-label="Ajouter un joueur sans téléphone" placeholder="Joueur sans téléphone" className={darkInput} />
            <Button type="submit" disabled={busy || !draft.trim()} aria-label="Ajouter" className="shrink-0 bg-white/10 border border-white/10 text-gray-100 hover:bg-white/15">
              <UserPlus className="h-4 w-4" />
            </Button>
          </form>

          {gap && view.joueurs.length > 0 && <p className="text-sm text-amber-200">{gap}</p>}

          <Button type="button" data-keep-color onClick={deal} disabled={busy || !!gap} className="w-full btn-primary-blood">
            <Shuffle className="mr-2 h-4 w-4" />{dealtGame ? 'Relancer le tirage' : 'Distribuer les rôles'}
          </Button>

          {toTell.length > 0 && (
            <div className="space-y-2">
              <h4 className="font-semibold">Rôles à souffler</h4>
              <ul className="divide-y divide-white/5 rounded-xl border border-white/10 bg-black/20">
                {toTell.map(p => {
                  const done = told.includes(p.id);
                  return (
                    <li key={p.id}>
                      <button type="button" data-keep-color aria-pressed={done}
                        onClick={() => setTold(prev => done ? prev.filter(id => id !== p.id) : [...prev, p.id])}
                        className={cn('w-full min-h-12 flex items-center gap-3 px-3 py-2 text-left', done && 'text-gray-500')}>
                        <Check className={cn('h-5 w-5 shrink-0', done ? 'text-emerald-400' : 'text-gray-600')} />
                        <span className="flex-1 font-medium">{p.prenom}</span>
                        <span className="text-sm">{getCharacterById(p.role_id!)?.name}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {dealtGame && toTell.length === 0 && <p className="text-sm text-emerald-300">Tous les joueurs ont leur rôle sur leur téléphone.</p>}
        </>
      )}
    </section>
  );
};

export default PhonePartyPanel;
