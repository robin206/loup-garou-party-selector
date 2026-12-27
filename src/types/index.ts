
export type CharacterType = {
  id: string;
  name: string;
  nameEn: string;
  icon: string;
  description: string;
  team: 'village' | 'werewolf' | 'solo';
  minPlayers?: number;
  recommended?: boolean;
  expansion: 'base' | 'new-moon' | 'characters-pack' | 'village' | 'bonus';
  actionPhase?: 'night' | 'day';
  actionOrder?: number;
  actionDescription?: string;
  instanceId?: string; // Added for multiple instances of the same character
  playerName?: string; // Added for associating player names with characters
  className?: string; // For special animations or styling
};

export type GameState = {
  players: number;
  characters: CharacterType[];
  selectedCharacters: string[];
  currentPhase?: GamePhase;
  aliveCharacters?: string[];
  mayor?: string | null; // instanceId du maire
  dayCount?: number;
  characterLinks?: CharacterLinks; // Added for linked characters
  showPlayerNames?: boolean; // To control visibility of player names
  gameCharacters?: CharacterType[]; // Added to store full expanded characters with player names
  completedSteps?: string[]; // Étapes cochées par le maître du jeu dans la phase en cours
};

export type CharacterLinks = {
  cupidLinks: string[]; // Changed to string[] for simpler management
  wildChildModel: string | null; // Character ID that the Wild Child has chosen as a model
  linkedCharactersVisible?: boolean; // Whether to show linked characters in the UI
};

export type ExpansionType = {
  id: string;
  name: string;
  description: string;
};

export type GamePhase = 
  | 'setup'
  | 'firstDay'
  | 'firstNight'
  | 'day'
  | 'night'
  | 'gameEnd';

export type GameAction = {
  id: string;
  character: string;
  description: string;
  phase: GamePhase;
  order: number;
};

export type GameNotification = {
  id: string;
  message: string;
  type: 'warning' | 'info' | 'error' | 'success';
  icon?: React.ReactNode;
  /** Révèle un lien secret : masquée avec les liens, remplacée si le choix change */
  secretLink?: 'lovers' | 'model';
  duration?: number; // Time in milliseconds before the notification is automatically removed
  timestamp: number; // To sort notifications by time
};

// Ajouter un type pour les musiques d'ambiance
export type AmbianceMusic = {
  id: string;
  name: string;
  file: string;
  category: 'day' | 'night' | 'vote';
}
