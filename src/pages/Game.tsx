import React from "react";
import { lazy, Suspense, useCallback, useState, useEffect } from 'react';
import { useLocation, Navigate, useNavigate } from 'react-router-dom';
import { GameState, CharacterType, GamePhase, CharacterLinks, GameNotification } from '@/types';
import Header from '@/components/Header';
import GameMasterGuide, { PlayerPick } from '@/components/GameMasterGuide';
import PlayerPickerDialog from '@/components/PlayerPickerDialog';
import { buildProjectorPlayers, characterKey, isMayorDead, playerLabel } from '@/lib/players';
import { toggleStep } from '@/lib/stepProgress';
import SoundSampler from '@/components/SoundSampler';
import CharactersList from '@/components/CharactersList';
import GameNotifications from '@/components/GameNotifications';
import PlayerNamesEditor from '@/components/PlayerNamesEditor';
import RandomAssignmentPanel from '@/components/RandomAssignmentPanel';
import { assignPlayersToRoles } from '@/lib/randomAssignment';
import { countPlayersByRole } from '@/lib/expandRoles';
import { loadLink, PartyLink, saveLink } from '@/lib/phone/party';
import { usePhoneSync } from '@/lib/phone/usePhoneSync';
import GameControlBar from '@/components/GameControlBar';
import { Heart, Skull, Leaf, Target, Swords } from 'lucide-react';
import { toast } from 'sonner';
import { v4 as uuidv4 } from 'uuid';
import { useAudio } from '@/hooks/useAudio';
import { useAmbianceControl } from '@/hooks/useAmbianceControl';
import { projector } from '@/lib/projector';
import { useProjectorSettings } from '@/lib/projectorSettings';
import { findLivingSamurai, resolveSamuraiStrike, SAMURAI_ID } from '@/lib/samurai';
import { Button } from "@/components/ui/button";

const GAME_STATE_STORAGE_KEY = 'werewolf-game-current-state';

const PhonePartyPanel = lazy(() => import('@/components/phone/PhonePartyPanel'));

const Game = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { playHunterWarning } = useAudio();
  const { startAmbiance } = useAmbianceControl();
  
  // Lu une seule fois. L'état de navigation survit à un rechargement de page et contient la partie
  // telle qu'elle était au départ : on l'efface ensuite pour que la sauvegarde soit reprise.
  const [initialGameState] = useState<GameState | null>(
    () => location.state as GameState || JSON.parse(localStorage.getItem(GAME_STATE_STORAGE_KEY) || 'null')
  );
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);
  
  if (!initialGameState) {
    return <Navigate to="/" replace />;
  }

  const { players, characters, selectedCharacters } = initialGameState;
  const [gamePhase, setGamePhase] = useState<GamePhase>(initialGameState.currentPhase || 'setup');
  const [dayCount, setDayCount] = useState<number>(initialGameState.dayCount || 1);
  const [selectedGameCharacters, setSelectedGameCharacters] = useState<CharacterType[]>([]);
  const [aliveCharacters, setAliveCharacters] = useState<string[]>(initialGameState.aliveCharacters || []);
  const [characterLinks, setCharacterLinks] = useState<CharacterLinks>(initialGameState.characterLinks || {
    cupidLinks: [],
    wildChildModel: null,
    linkedCharactersVisible: true
  });
  const [mayor, setMayor] = useState<string | null>(initialGameState.mayor ?? null);
  // Choix de joueur ouvert (maire, amoureux, modèle)
  const [playerPick, setPlayerPick] = useState<PlayerPick | null>(null);
  const [gameNotifications, setGameNotifications] = useState<GameNotification[]>([]);
  const [showPlayerNames, setShowPlayerNames] = useState<boolean>(initialGameState.showPlayerNames || false);
  // Étapes cochées par le maître du jeu dans la phase en cours (remises à zéro à chaque changement de phase)
  const [completedSteps, setCompletedSteps] = useState<string[]>(initialGameState.completedSteps || []);

  const WILD_CHILD_ANIMATION_DURATION = 20000; // 20 seconds

  useEffect(() => {
    if (characters && selectedCharacters && selectedCharacters.length > 0) {
      if (initialGameState && initialGameState.gameCharacters) {
        setSelectedGameCharacters(initialGameState.gameCharacters);
        
        if (!initialGameState.aliveCharacters) {
          const aliveIds = initialGameState.gameCharacters.map(char => char.instanceId || char.id);
          setAliveCharacters(aliveIds);
        }
        
        toast.success(`Partie restaurée avec ${players} joueurs et ${selectedCharacters.length} rôles!`);
      } else {
        const characterCounts = countPlayersByRole(selectedCharacters);
        
        const expandedCharacters: CharacterType[] = [];
        
        Object.entries(characterCounts).forEach(([charId, count]) => {
          const character = characters.find(c => c.id === charId);
          if (!character) return;
          
          const updatedCharacter = createCharacterWithActions(character);
          
          for (let i = 0; i < count; i++) {
            const instanceId = count > 1 ? `${charId}-${i+1}` : charId;
            expandedCharacters.push({
              ...updatedCharacter,
              instanceId
            });
          }
        });
        
        setSelectedGameCharacters(expandedCharacters);
        
        const aliveIds = expandedCharacters.map(char => char.instanceId || char.id);
        setAliveCharacters(aliveIds);
        
        toast.success(`${players} joueurs prêts à jouer avec ${selectedCharacters.length} rôles!`);
      }
    }
  }, [characters, selectedCharacters, players, initialGameState]);

  useEffect(() => {
    if (selectedGameCharacters.length > 0) {
      const currentGameState: GameState = {
        players,
        characters,
        selectedCharacters,
        currentPhase: gamePhase,
        dayCount,
        aliveCharacters,
        characterLinks,
        mayor,
        showPlayerNames,
        gameCharacters: selectedGameCharacters,
        completedSteps
      };
      
      localStorage.setItem(GAME_STATE_STORAGE_KEY, JSON.stringify(currentGameState));
    }
  }, [gamePhase, dayCount, aliveCharacters, characterLinks, mayor, showPlayerNames, selectedGameCharacters, completedSteps, players, characters, selectedCharacters]);

  const { enabled: projectorEnabled, playersEnabled: projectorPlayersEnabled, mayorEnabled: projectorMayorEnabled } = useProjectorSettings();

  const sendPlayersToProjector = useCallback(() => {
    if (!projectorEnabled) return;
    if (!projectorPlayersEnabled) {
      projector.hidePlayers();
      return;
    }
    projector.updatePlayers(buildProjectorPlayers(selectedGameCharacters, aliveCharacters, projectorMayorEnabled ? mayor : null));
  }, [selectedGameCharacters, aliveCharacters, mayor, projectorEnabled, projectorPlayersEnabled, projectorMayorEnabled]);

  useEffect(() => { sendPlayersToProjector(); }, [sendPlayersToProjector]);

  // Répondre aux "PROJECTOR_READY" (nouvelle fenêtre projecteur ouverte)
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel("loupgarou-projector");
    const handler = (e: MessageEvent) => {
      if (e.data?.type === "PROJECTOR_READY") sendPlayersToProjector();
    };
    ch.addEventListener("message", handler);
    return () => {
      ch.removeEventListener("message", handler);
      ch.close();
    };
  }, [sendPlayersToProjector]);

  const createCharacterWithActions = (char: CharacterType): CharacterType => {
    if (char.id === 'werewolf') {
      return {
        ...char, 
        actionPhase: 'night' as const, 
        actionOrder: 10, 
        actionDescription: 'Demandez aux Loups-Garous de se réveiller et de choisir une victime.'
      };
    } else if (char.id === 'seer') {
      return {
        ...char, 
        actionPhase: 'night' as const, 
        actionOrder: 20, 
        actionDescription: 'Demandez à la Voyante de se réveiller et de désigner un joueur dont elle veut connaître l\'identité.'
      };
    } else if (char.id === 'witch') {
      return {
        ...char, 
        actionPhase: 'night' as const, 
        actionOrder: 30, 
        actionDescription: 'Demandez à la Sorcière de se réveiller. Montrez-lui la victime et demandez si elle veut utiliser sa potion de vie ou de mort.'
      };
    } else if (char.id === 'hunter') {
      return {
        ...char, 
        actionPhase: 'day' as const, 
        actionOrder: 10, 
        actionDescription: 'Si le Chasseur est tué, il doit immédiatement désigner un joueur qui mourra avec lui.'
      };
    } else if (char.id === 'cupid') {
      return {
        ...char, 
        actionPhase: 'night' as const, 
        actionOrder: 5, 
        actionDescription: 'Lors de la première nuit uniquement, demandez à Cupidon de désigner deux amoureux.'
      };
    } else if (char.id === 'white-werewolf') {
      return {
        ...char, 
        actionPhase: 'night' as const, 
        actionOrder: 35, 
        actionDescription: 'Une fois dans la partie, le Loup-Garou Blanc peut éliminer un autre Loup-Garou.'
      };
    } else if (char.id === 'big-bad-wolf') {
      return {
        ...char, 
        actionPhase: 'night' as const, 
        actionOrder: 11, 
        actionDescription: 'Si le Grand Méchant Loup est seul, il peut dévorer une seconde victime.'
      };
    } else if (char.id === 'wild-child') {
      return {
        ...char, 
        actionPhase: 'night' as const, 
        actionOrder: 3, 
        actionDescription: 'Lors de la première nuit, l\'Enfant Sauvage choisit un modèle parmi les joueurs.'
      };
    } else if (char.id === 'fox') {
      return {
        ...char, 
        actionPhase: 'night' as const, 
        actionOrder: 22, 
        actionDescription: 'Le Renard peut désigner 3 joueurs adjacents et savoir s\'il y a un loup-garou parmi eux.'
      };
    } else if (char.id === 'stuttering-judge') {
      return {
        ...char, 
        actionPhase: 'day' as const, 
        actionOrder: 5, 
        actionDescription: 'Le Juge Bègue peut demander un second vote pendant la journée (une fois par partie).'
      };
    } else if (char.id === 'two-sisters') {
      return {
        ...char, 
        actionPhase: 'night' as const, 
        actionOrder: 27, 
        actionDescription: 'Les Deux Soeurs se réveillent et peuvent échanger des informations.'
      };
    } else if (char.id === 'three-brothers') {
      return {
        ...char, 
        actionPhase: 'night' as const, 
        actionOrder: 28, 
        actionDescription: 'Les Trois Frères se réveillent et peuvent échanger des informations.'
      };
    } else if (char.id === 'pied-piper') {
      return {
        ...char, 
        actionPhase: 'night' as const, 
        actionOrder: 40, 
        actionDescription: 'Le Joueur de Flûte peut enchanter 2 joueurs chaque nuit.'
      };
    } else if (char.id === 'elder') {
      return {
        ...char, 
        actionPhase: 'night' as const, 
        actionOrder: 50, 
        actionDescription: 'L\'Ancien peut survivre à la première attaque des loups-garous.'
      };
    }
    return char;
  };

  const handleToggleStep = (stepId: string) => {
    setCompletedSteps(prev => toggleStep(prev, stepId));
  };

  const handlePhaseChange = (newPhase: GamePhase) => {
    setGamePhase(newPhase);
    setCompletedSteps([]);
    
    if (newPhase === 'day' && gamePhase === 'night') {
      setDayCount(prevCount => prevCount + 1);
    }

    // Les boutons de changement de phase lancent aussi l'ambiance (musique, projecteur, lumière)
    if (newPhase === 'firstDay' || newPhase === 'day') {
      startAmbiance('day');
    } else if (newPhase === 'firstNight' || newPhase === 'night') {
      startAmbiance('night');
    }
    
    toast.success(`Phase changée: ${newPhase}`);
  };

  const addNotification = (notification: Omit<GameNotification, 'id' | 'timestamp'>) => {
    const id = uuidv4();
    const newNotification: GameNotification = {
      ...notification,
      id,
      timestamp: Date.now()
    };

    // Un nouveau choix d'amoureux ou de modèle remplace le rappel du précédent
    setGameNotifications(prev => [
      ...prev.filter(n => !notification.secretLink || n.secretLink !== notification.secretLink),
      newNotification
    ]);

    if (notification.duration && 
        !notification.message.includes('amoureux') && 
        !notification.message.includes('Enfant Sauvage') &&
        !notification.message.includes('Chasseur')) {
      setTimeout(() => {
        dismissNotification(id);
      }, notification.duration);
    }
  };

  const dismissNotification = (id: string) => {
    setGameNotifications(prev => prev.filter(n => n.id !== id));
  };

  const removeSecretNotification = (link: GameNotification['secretLink']) => {
    setGameNotifications(prev => prev.filter(n => n.secretLink !== link));
  };

  const handleKillCharacter = (characterId: string) => {
    if (aliveCharacters.includes(characterId)) {
      setAliveCharacters(prev => prev.filter(id => id !== characterId));
      const character = selectedGameCharacters.find(c => c.instanceId === characterId || c.id === characterId);
      
      if (character) {
        toast.error(`Le personnage ${character.name} a été éliminé`);
        
        if (characterLinks.cupidLinks && characterLinks.cupidLinks.includes(characterId)) {
          const otherLoverId = characterLinks.cupidLinks.find(id => id !== characterId);
          if (otherLoverId) {
            const otherLover = selectedGameCharacters.find(c => (c.instanceId || c.id) === otherLoverId);
            if (otherLover) {
              addNotification({
                message: `${character.name} était amoureux. ${otherLover.name} doit mourir de chagrin !`,
                type: 'warning',
                icon: <Heart className="h-5 w-5 text-pink-500 fill-pink-500" />
              });
            }
          }
        }
        
        if (characterLinks.wildChildModel === characterId) {
          const wildChild = selectedGameCharacters.find(c => c.id === 'wild-child');
          if (wildChild) {
            addNotification({
              message: `Le modèle de l'Enfant Sauvage est mort ! L'Enfant Sauvage rejoint maintenant le camp des Loups-Garous.`,
              type: 'warning',
              icon: <Leaf className="h-5 w-5 text-green-500" />
            });
            
            if (wildChild) {
              const wildChildId = wildChild.instanceId || wildChild.id;
              handleLinkCharacter('wildChild', wildChildId, 'convert-to-werewolf');
            }
          }
        }
        
        if (character.id === 'hunter') {
          addNotification({
            message: `Le Chasseur (${character.playerName || character.name}) est mort ! Il doit immédiatement désigner un joueur qui mourra avec lui.`,
            type: 'warning',
            icon: <Target className="h-5 w-5 text-red-500" />
          });
          
          playHunterWarning();
        }

        // Rappel Samouraï : si un Samouraï vivant est en jeu, la mort peut venir de son sabre
        const livingSamurai = findLivingSamurai(
          selectedGameCharacters,
          aliveCharacters.filter(id => id !== characterId)
        );
        if (livingSamurai && character.id !== SAMURAI_ID) {
          const strike = resolveSamuraiStrike(livingSamurai, character);
          addNotification({
            message: `Si cette mort est due au Samouraï : ${strike.message}`,
            type: strike.harakiri ? 'warning' : 'info',
            icon: <Swords className="h-5 w-5 text-amber-500" />,
            duration: 12000
          });
        }
      }
    } else {
      setAliveCharacters(prev => [...prev, characterId]);
      const characterName = selectedGameCharacters.find(c => c.instanceId === characterId || c.id === characterId)?.name;
      toast.success(`Le personnage ${characterName} a été ressuscité`);
    }
  };

  const handleLinkCharacter = (type: 'cupid' | 'wildChild', characterId: string, targetId: string) => {
    if (type === 'cupid') {
      if (!targetId) {
        setCharacterLinks(prev => ({
          ...prev,
          cupidLinks: []
        }));
        removeSecretNotification('lovers');
        toast.info('Lien amoureux retiré');
        return;
      }
      
      if (characterLinks.cupidLinks && characterLinks.cupidLinks.length === 2) {
        setCharacterLinks(prev => ({
          ...prev,
          cupidLinks: [targetId]
        }));
        
        toast.info('Nouvelle sélection d\'amoureux commencée');
        return;
      }
      
      if (characterLinks.cupidLinks && characterLinks.cupidLinks.length === 1) {
        if (characterLinks.cupidLinks[0] === targetId) {
          toast.error('Vous ne pouvez pas sélectionner le même personnage deux fois');
          return;
        }
        
        const newLinks = [characterLinks.cupidLinks[0], targetId];
        
        setCharacterLinks(prev => ({
          ...prev,
          cupidLinks: newLinks
        }));
        
        const char1 = selectedGameCharacters.find(c => (c.instanceId || c.id) === newLinks[0]);
        const char2 = selectedGameCharacters.find(c => (c.instanceId || c.id) === targetId);
        
        if (char1 && char2) {
          toast.success(`${char1.name} et ${char2.name} sont maintenant amoureux!`);
          
          addNotification({
            message: `${char1.name} et ${char2.name} sont maintenant amoureux ! Si l'un d'eux meurt, l'autre mourra de chagrin.`,
            type: 'info',
            secretLink: 'lovers',
            icon: <Heart className="h-5 w-5 text-pink-500 fill-pink-500" />,
            duration: 15000
          });
        }
      } else {
        setCharacterLinks(prev => ({
          ...prev,
          cupidLinks: [targetId]
        }));
        
        toast.info('Premier amoureux sélectionné, choisissez maintenant le second');
      }
    } 
    
    if (type === 'wildChild') {
      if (targetId === 'convert-to-werewolf') {
        const wildChild = selectedGameCharacters.find(c => (c.instanceId || c.id) === characterId);
        
        if (wildChild) {
          setSelectedGameCharacters(prev => 
            prev.map(c => 
              (c.instanceId || c.id) === characterId 
                ? { 
                    ...c, 
                    team: 'werewolf' as const,
                    className: 'animate-wild-child-transformation'
                  } 
                : c
            )
          );
          
          toast.warning(`${wildChild.name} est maintenant un Loup-Garou!`, {
            description: "Son modèle a été tué et il a rejoint le camp des Loups-Garous.",
            duration: WILD_CHILD_ANIMATION_DURATION,
          });
        }
        
        return;
      }
      
      if (!targetId) {
        setCharacterLinks(prev => ({
          ...prev,
          wildChildModel: null
        }));
        removeSecretNotification('model');
        toast.info('Modèle de l\'Enfant Sauvage retiré');
        return;
      }
      
      setCharacterLinks(prev => ({
        ...prev,
        wildChildModel: targetId
      }));
      
      const model = selectedGameCharacters.find(c => (c.instanceId || c.id) === targetId);
      
      if (model) {
        toast.success(`${model.name} est maintenant le modèle de l'Enfant Sauvage!`);
        
        addNotification({
          message: `${model.name} est le modèle de l'Enfant Sauvage. Si le modèle meurt, l'Enfant Sauvage deviendra un Loup-Garou.`,
          type: 'info',
          secretLink: 'model',
          icon: <Leaf className="h-5 w-5 text-green-500" />,
          duration: 15000
        });
      }
    }
  };
  
  const labelOf = (id: string) => {
    const character = selectedGameCharacters.find(c => characterKey(c) === id);
    return character ? playerLabel(character, selectedGameCharacters) : '';
  };

  const handleSetMayor = (id: string | null) => {
    setMayor(id);
    toast.success(id ? `${labelOf(id)} est maire` : "Il n'y a plus de maire");
  };

  /** Les deux amoureux d'un coup, depuis l'étape de Cupidon */
  const handleSetLovers = (ids: string[]) => {
    setCharacterLinks(prev => ({ ...prev, cupidLinks: ids }));
    const names = ids.map(labelOf).join(' et ');
    toast.success(`${names} sont maintenant amoureux !`);
    addNotification({
      message: `${names} sont maintenant amoureux ! Si l'un d'eux meurt, l'autre mourra de chagrin.`,
      type: 'info',
      secretLink: 'lovers',
      icon: <Heart className="h-5 w-5 text-pink-500 fill-pink-500" />
    });
  };

  const linksVisible = characterLinks.linkedCharactersVisible !== false;
  const toggleLinks = () => {
    setCharacterLinks(prev => ({ ...prev, linkedCharactersVisible: prev.linkedCharactersVisible === false }));
  };

  // Un nouveau tirage change les joueurs de rôle : maire et liens de l'ancien tirage n'ont plus de sens
  const resetMayorAndLinks = () => {
    setMayor(null);
    setCharacterLinks(prev => ({ ...prev, cupidLinks: [], wildChildModel: null }));
    setGameNotifications(prev => prev.filter(n => !n.secretLink));
  };

  const renderPlayerPicker = () => {
    if (!playerPick) return null;
    const close = () => setPlayerPick(null);
    const alive = selectedGameCharacters.filter(c => aliveCharacters.includes(characterKey(c)));
    const common = { characters: selectedGameCharacters, showRoles: showPlayerNames, onClose: close };

    if (playerPick === 'mayor') {
      return <PlayerPickerDialog {...common}
        title={isMayorDead(mayor, aliveCharacters) ? 'Choisir le nouveau maire' : 'Choisir le maire'}
        description="Seuls les joueurs vivants sont proposés."
        candidates={alive} count={1} selected={mayor ? [mayor] : []}
        onConfirm={([id]) => { handleSetMayor(id); close(); }}
        onClear={mayor ? () => { handleSetMayor(null); close(); } : undefined} />;
    }
    if (playerPick === 'lovers') {
      return <PlayerPickerDialog {...common}
        title="Choisir les amoureux" description="Touche les deux joueurs désignés par Cupidon."
        candidates={alive} count={2} selected={characterLinks.cupidLinks}
        onConfirm={ids => { handleSetLovers(ids); close(); }}
        onClear={characterLinks.cupidLinks.length > 0 ? () => { handleLinkCharacter('cupid', '', ''); close(); } : undefined} />;
    }
    return <PlayerPickerDialog {...common}
      title="Choisir le modèle" description="Touche le joueur désigné par l'Enfant sauvage."
      candidates={alive.filter(c => c.id !== 'wild-child')} count={1}
      selected={characterLinks.wildChildModel ? [characterLinks.wildChildModel] : []}
      onConfirm={([id]) => { handleLinkCharacter('wildChild', '', id); close(); }}
      onClear={characterLinks.wildChildModel ? () => { handleLinkCharacter('wildChild', '', ''); close(); } : undefined} />;
  };

  const handlePlayerNameChange = (characterId: string, name: string) => {
    setSelectedGameCharacters(prev => 
      prev.map(char => 
        (char.instanceId || char.id) === characterId 
          ? { ...char, playerName: name } 
          : char
      )
    );
    
    toast.success(`Prénom "${name}" associé au personnage`);
  };
  
  // Bloc Partie aléatoire masqué par défaut, affiché par le lien de l'étape 1
  const [showRandomPanel, setShowRandomPanel] = useState(false);
  const handleShowRandomPanel = () => {
    setShowRandomPanel(true);
    setTimeout(() => document.getElementById('partie-aleatoire')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  // Partie aléatoire : chaque prénom de la soirée est tiré au sort sur un rôle
  const handleRandomAssign = (players: string[]) => {
    try {
      setSelectedGameCharacters(assignPlayersToRoles(selectedGameCharacters, players));
      resetMayorAndLinks();
      setShowPlayerNames(true);
      toast.success(`Rôles tirés au sort pour ${players.length} joueurs`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Tirage impossible');
    }
  };

  // Partie par téléphone : inscription par QR code, tirage et état du jeu envoyés aux joueurs
  const [phoneLink, setPhoneLink] = useState<PartyLink | null>(() => loadLink());
  const [showPhonePanel, setShowPhonePanel] = useState(false);
  const phoneActive = usePhoneSync(phoneLink, gamePhase, dayCount, aliveCharacters, selectedGameCharacters);
  const handlePhoneLinkChange = useCallback((link: PartyLink | null) => {
    saveLink(link);
    setPhoneLink(link);
  }, []);
  const handleShowPhonePanel = () => {
    setShowPhonePanel(true);
    setTimeout(() => document.getElementById('partie-telephone')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  };
  const handlePhoneDealt = (dealtCharacters: CharacterType[]) => {
    setSelectedGameCharacters(dealtCharacters);
    resetMayorAndLinks();
    setAliveCharacters(dealtCharacters.map(c => c.instanceId || c.id));
    setShowPlayerNames(true);
    toast.success('Rôles envoyés aux téléphones');
  };

  const togglePlayerNames = () => {
    setShowPlayerNames(prev => !prev);
  };
  
  const handleEndGame = () => {
    // Les joueurs restent inscrits, leurs téléphones attendent la partie suivante
    if (phoneActive && phoneLink) {
      const { id } = phoneLink;
      handlePhoneLinkChange({ id, dealt: {} });
      import('@/lib/phone/client')
        .then(({ host }) => host.reopen(id, []))
        .catch(() => toast.error("Les téléphones n'ont pas été prévenus de la fin de partie"));
    }
    // La fin de partie n'impacte plus le projecteur (reste sur la vidéo en cours)
    localStorage.removeItem(GAME_STATE_STORAGE_KEY);
    toast.success("Partie terminée et sauvegarde effacée");
    navigate("/", { replace: true });
  };
  
  const handleReturnToSetup = () => {
    setGamePhase('setup');
    setCompletedSteps([]);
    toast.success("Retour à la phase de préparation");
  };

  return (
    <div className="app-shell">
      <Header />
      <main className="flex-1 w-full max-w-6xl mx-auto pt-24 pb-24 px-4 flex flex-col items-center justify-center">
        <div className="w-full flex flex-col items-center">
          <GameMasterGuide 
            characters={selectedGameCharacters}
            phase={gamePhase}
            onPhaseChange={handlePhaseChange}
            dayCount={dayCount}
            aliveCharacters={aliveCharacters}
            onReturnToSetup={gamePhase !== 'setup' ? handleReturnToSetup : undefined}
            completedSteps={completedSteps}
            onToggleStep={handleToggleStep}
            onShowRandomAssignment={handleShowRandomPanel}
            onShowPhoneParty={handleShowPhonePanel}
            mayor={mayor}
            characterLinks={characterLinks}
            onPickPlayer={setPlayerPick}
          />
          {selectedGameCharacters.length > 0 && (
            <div className="mt-6 w-full max-w-md sm:max-w-[600px]">
              {gamePhase === 'setup' && (
                <div className="mb-4 space-y-4">
                  {(showPhonePanel || phoneActive) && (
                    <Suspense fallback={null}>
                      <PhonePartyPanel
                        characters={selectedGameCharacters}
                        link={phoneLink}
                        dealtGame={phoneActive}
                        onLinkChange={handlePhoneLinkChange}
                        onDealt={handlePhoneDealt}
                        onClose={() => setShowPhonePanel(false)}
                      />
                    </Suspense>
                  )}
                  {/* Rôles distribués sur les téléphones : on ne change plus un prénom à la main */}
                  {!phoneActive && (
                    <PlayerNamesEditor
                      characters={selectedGameCharacters}
                      onPlayerNameChange={handlePlayerNameChange}
                    />
                  )}
                  {showRandomPanel && !phoneActive && (
                    <RandomAssignmentPanel
                      characters={selectedGameCharacters}
                      onAssign={handleRandomAssign}
                      onClose={() => setShowRandomPanel(false)}
                    />
                  )}
                </div>
              )}
              <CharactersList 
                characters={selectedGameCharacters}
                aliveCharacters={aliveCharacters}
                onKillCharacter={handleKillCharacter}
                characterLinks={characterLinks}
                onLinkCharacter={handleLinkCharacter}
                showPlayerNames={showPlayerNames}
                onTogglePlayerNames={togglePlayerNames}
                mayor={mayor}
                onToggleLinks={toggleLinks}
                onSetMayor={handleSetMayor}
                onPickMayor={() => setPlayerPick('mayor')}
              />
              <GameNotifications 
                notifications={linksVisible ? gameNotifications : gameNotifications.filter(n => !n.secretLink)} 
                onDismiss={dismissNotification} 
              />
              <div className="mt-10 flex justify-center">
                <Button
                  variant="ghost"
                  size="lg"
                  onClick={handleEndGame}
                  className="w-full border border-werewolf-accent/40 text-werewolf-accent hover:bg-werewolf-accent/10 hover:text-werewolf-accent"
                >
                  <Skull className="mr-2 h-5 w-5" />
                  Terminer la partie
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>
      <div className="sticky bottom-0 left-0 right-0 w-full">
        <SoundSampler />
      </div>
      <GameControlBar />
      {renderPlayerPicker()}
    </div>
  );
};

export default Game;
