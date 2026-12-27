import React, { useState } from 'react';
import { Check, User } from 'lucide-react';
import { CharacterType } from '@/types';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { characterKey, playerLabel } from '@/lib/players';
import { cn } from '@/lib/utils';

interface PlayerPickerDialogProps {
  title: string;
  description: string;
  /** Joueurs proposés */
  candidates: CharacterType[];
  /** Tous les joueurs, pour numéroter les personnages en plusieurs exemplaires */
  characters: CharacterType[];
  /** Nombre exact de joueurs à choisir */
  count: number;
  selected: string[];
  /** Faux : le rôle d'un joueur qui a un prénom n'est pas montré */
  showRoles: boolean;
  onConfirm: (ids: string[]) => void;
  /** Présent quand un choix existe déjà et peut être retiré */
  onClear?: () => void;
  onClose: () => void;
}

/** Choix d'un ou plusieurs joueurs (maire, modèle, amoureux). Rien n'est enregistré avant Valider. */
const PlayerPickerDialog: React.FC<PlayerPickerDialogProps> = ({
  title, description, candidates, characters, count, selected, showRoles, onConfirm, onClear, onClose
}) => {
  const [picked, setPicked] = useState(() => selected.filter(id => candidates.some(c => characterKey(c) === id)));

  const toggle = (id: string) => setPicked(prev =>
    prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id].slice(-count));

  const sorted = [...candidates].sort((a, b) =>
    playerLabel(a, characters).localeCompare(playerLabel(b, characters), 'fr', { numeric: true }));

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-w-md max-h-[90dvh] flex flex-col bg-gray-900 border-white/10 text-gray-100">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="text-gray-300">{description}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2 overflow-y-auto p-1">
          {sorted.map(c => {
            const id = characterKey(c);
            const active = picked.includes(id);
            const withRole = showRoles || !c.playerName;
            return (
              <button key={id} type="button" aria-pressed={active} onClick={() => toggle(id)}
                className={cn(
                  'flex min-h-14 min-w-0 items-center gap-2 rounded-xl border px-2 py-2 text-left transition-colors',
                  active ? 'border-green-500 bg-green-600/20' : 'border-white/10 bg-white/5 hover:bg-white/10'
                )}>
                {withRole
                  ? <img src={c.icon} alt="" className="h-9 w-9 shrink-0 object-contain" />
                  : <User className="h-6 w-6 shrink-0 text-gray-400" />}
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-medium leading-tight">{playerLabel(c, characters)}</span>
                  {c.playerName && withRole && <span className="block text-xs text-gray-400">{c.name}</span>}
                </span>
                {active && <Check className="h-5 w-5 shrink-0 text-green-400" />}
              </button>
            );
          })}
        </div>
        <DialogFooter className="gap-2 sm:space-x-0">
          {onClear && (
            <Button type="button" variant="ghost" className="text-red-300 hover:bg-white/10 hover:text-red-200" onClick={onClear}>
              Retirer ce choix
            </Button>
          )}
          <Button type="button" className="btn-primary-blood" disabled={picked.length !== count} onClick={() => onConfirm(picked)}>
            {count > 1 ? `Valider (${picked.length} sur ${count})` : 'Valider'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PlayerPickerDialog;
