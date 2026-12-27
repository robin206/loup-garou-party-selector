import { characterRules } from './characterRules';
import { getCharacterById } from './characters';

/**
 * Fiche de chaque rôle pour le téléphone du joueur : règle détaillée (characterRules, dont les
 * identifiants diffèrent de ceux de characters.ts) et conseils de jeu.
 */
interface RoleSheet {
  /** Identifiant dans characterRules, absent si aucune règle détaillée n'existe */
  rule?: string;
  goal: string;
  tips: string[];
}

const VILLAGE = 'Éliminer tous les loups-garous avec le village.';
const LOUPS = 'Éliminer tous les villageois avec la meute.';

export const roleSheets: Record<string, RoleSheet> = {
  'werewolf': { rule: 'loups-garous', goal: LOUPS, tips: [
    "Participe au débat comme un villageois. Un joueur soudain muet attire les soupçons.",
    "Ne défends pas trop vite un autre loup. S'il tombe, on se souviendra de toi.",
    "Évite de voter toujours comme les autres loups, le village finit par le remarquer."] },
  'villager': { rule: 'simples-villageois', goal: VILLAGE, tips: [
    "Tu n'as rien à perdre, donc parle, pose des questions et note qui change d'avis.",
    "Regarde les votes des jours passés, ils en disent plus que les discours.",
    "Tu peux laisser croire que tu as un pouvoir pour détourner les loups des vrais rôles."] },
  'cupid': { rule: 'cupidon', goal: "Gagner avec le village, ou avec ton couple si tu en fais partie et qu'il réunit deux camps.", tips: [
    "Tu agis seulement la première nuit. Ensuite, tu joues comme un villageois.",
    "Observe tes amoureux. S'ils se protègent trop, l'un des deux est peut-être loup.",
    "Te choisir toi-même est possible, mais tu mourras si l'autre meurt."] },
  'little-girl': { rule: 'petite-fille', goal: VILLAGE, tips: [
    "N'espionne pas chaque nuit. Un seul coup d'œil au bon moment suffit.",
    "Évite d'annoncer ce que tu as vu mot pour mot, les loups comprendraient.",
    "Oriente le débat par des questions plutôt que par des accusations."] },
  'witch': { rule: 'sorciere', goal: VILLAGE, tips: [
    "Garde ta potion de mort pour un joueur dont tu es presque sûr.",
    "Sauver quelqu'un la première nuit t'indique une personne qui n'est sans doute pas loup.",
    "Si tu te sens visé, utilise tes potions avant de mourir avec."] },
  'seer': { rule: 'voyante', goal: VILLAGE, tips: [
    "Sonde d'abord les joueurs influents, leur camp compte plus que celui des discrets.",
    "Ne te dévoile pas trop tôt, tu serais la prochaine victime.",
    "Si tu es sur le point d'être éliminé, donne toutes tes découvertes."] },
  'hunter': { rule: 'chasseur', goal: VILLAGE, tips: [
    "Garde toujours en tête le nom de ton meilleur suspect, tu devras tirer vite.",
    "Laisser entendre que tu es dangereux peut retenir les loups.",
    "Sans certitude, vise quelqu'un qui a défendu un loup déjà éliminé."] },
  'thief': { rule: 'voleur', goal: 'Dépend de la carte que tu gardes.', tips: [
    "Si les deux cartes proposées sont des loups, tu dois en prendre une dans les règles habituelles.",
    "La carte que tu laisses est une information : ce rôle n'est pas en jeu.",
    "Ne dis pas trop vite que tu étais le Voleur, on te demandera ce que tu as pris."] },
  'salvator': { rule: 'salvateur', goal: VILLAGE, tips: [
    "Tu ne peux pas protéger la même personne deux nuits de suite. Prévois ton ordre.",
    "Protège les joueurs qui parlent juste, les loups les visent en premier.",
    "Une nuit sans mort vient peut-être de toi. Retiens qui tu protégeais."] },
  'idiot': { rule: 'idiot', goal: VILLAGE, tips: [
    "Le vote du village ne te tue pas, tu peux donc prendre des risques en débat.",
    "Une fois révélé, tu ne votes plus mais ta parole devient crédible.",
    "Attirer les soupçons sur toi peut sauver un rôle important."] },
  'scapegoat': { rule: 'bouc', goal: VILLAGE, tips: [
    "Une égalité te tue. Compte les voix avant la fin du vote.",
    "Pousse les indécis à choisir, sans dire pourquoi.",
    "Rallie-toi à une majorité claire plutôt qu'à ton suspect isolé."] },
  'ancient': { rule: 'ancien', goal: VILLAGE, tips: [
    "Tu résistes à la première attaque des loups, mais pas au vote du village.",
    "Si le village t'élimine, les villageois perdent leurs pouvoirs. Défends-toi vraiment.",
    "Te montrer un peu bavard peut attirer les loups et leur faire perdre une nuit."] },
  'pied-piper': { rule: 'joueur-flute', goal: 'Charmer tous les joueurs encore en vie.', tips: [
    "Reste discret, tout le monde a intérêt à t'éliminer.",
    "Charme d'abord ceux qui ont des chances de survivre longtemps.",
    "Compte les joueurs non charmés avant chaque vote pour savoir qui laisser partir."] },
  'white-wolf': { rule: 'loup-blanc', goal: 'Être le dernier survivant.', tips: [
    "Les loups te croient de leur côté. Garde leur confiance le plus longtemps possible.",
    "N'élimine pas un loup trop tôt, la meute t'aide à réduire le village.",
    "Vise l'équilibre entre les deux camps jusqu'aux derniers tours."] },
  'raven': { rule: 'corbeau', goal: VILLAGE, tips: [
    "Tes deux voix pèsent surtout quand le village est partagé.",
    "Ne marque pas toujours la même personne, on devinerait ton rôle.",
    "Écoute comment le joueur marqué se défend, et qui vole à son secours."] },
  'wolf-father': { rule: 'infect', goal: LOUPS, tips: [
    "Ton infection ne sert qu'une fois. Garde-la pour un rôle utile ou un joueur écouté.",
    "Un joueur infecté garde son pouvoir, une Voyante devient donc très précieuse.",
    "En journée, joue comme un loup ordinaire : discret mais présent."] },
  'wolf-hound': { rule: 'chien-loup', goal: 'Gagner avec le camp que tu choisis la première nuit.', tips: [
    "Choisis selon le nombre de loups : s'ils sont peu nombreux, tu fais la différence.",
    "Personne ne connaît ton choix, tu peux donc défendre les deux versions.",
    "Une fois ton camp choisi, tiens-t'y dans tes votes."] },
  'big-wolf': { rule: 'grand-mechant-loup', goal: LOUPS, tips: [
    "Ton pouvoir s'arrête dès qu'un loup meurt. Protège la meute au début.",
    "Pour ta seconde victime, vise un joueur que la meute n'ose pas attaquer.",
    "Deux morts la même nuit révèlent ta présence. Prépare une autre explication."] },
  'wild-child': { rule: 'enfant-sauvage', goal: 'Gagner avec le village, ou avec les loups si ton modèle meurt.', tips: [
    "Choisis un modèle qui a des chances de survivre si tu veux rester villageois.",
    "Ne défends pas ton modèle trop ouvertement, on devinerait le lien.",
    "Si tu deviens loup, garde le même comportement qu'avant."] },
  'fox': { rule: 'renard', goal: VILLAGE, tips: [
    "Flaire un groupe suspect au début. Une réponse négative te coûte ton pouvoir.",
    "Trois innocents d'un coup, c'est une information énorme pour le village.",
    "Croise les groupes d'une nuit à l'autre pour isoler le loup."] },
  'devoted-servant': { rule: 'servante', goal: 'Gagner avec le village, puis avec le camp de la carte que tu prends.', tips: [
    "Tu échanges avant que la carte de l'éliminé soit montrée. Demande-toi si son rôle vaut le coup.",
    "Un joueur très actif avait peut-être un pouvoir intéressant.",
    "Attendre te garde des options, mais tu peux mourir avant de servir."] },
  'three-brothers': { rule: 'freres-soeurs', goal: VILLAGE, tips: [
    "Tu connais deux innocents. Appuie-toi sur eux pour les votes.",
    "Ne votez pas toujours pareil, les loups vous repéreraient tous les trois.",
    "Si l'un de vous est accusé, un autre peut le défendre en restant prudent."] },
  'two-sisters': { rule: 'freres-soeurs', goal: VILLAGE, tips: [
    "Tu es sûre de l'innocence de l'autre sœur, c'est rare dans ce jeu.",
    "Mettez-vous d'accord la nuit, mais argumentez séparément le jour.",
    "Si ta sœur meurt, regarde qui l'accusait la veille."] },
  'bear-tamer': { rule: 'montreur', goal: VILLAGE, tips: [
    "Si l'ours grogne, un de tes deux voisins est loup. Observe-les.",
    "Quand un voisin meurt, le grognement concerne le joueur suivant.",
    "Te révéler tôt peut aider, car ton information est visible par tous."] },
  'actor': { rule: 'comedien', goal: VILLAGE, tips: [
    "Chaque pouvoir ne sert qu'une fois, garde le plus fort pour le bon moment.",
    "Un pouvoir d'information est plus utile en début de partie.",
    "Les trois cartes sont visibles de tous, les loups savent donc ce que tu peux faire."] },
  'rusty-knight': { rule: 'chevalier', goal: VILLAGE, tips: [
    "Te faire dévorer par les loups n'est pas perdu, l'un d'eux tombera ensuite.",
    "Évite d'être éliminé par le vote, ton épée ne servirait à rien.",
    "Parle assez pour intéresser les loups, sans annoncer ton rôle."] },
  'stuttering-judge': { rule: 'juge', goal: VILLAGE, tips: [
    "Vérifie que le meneur a bien vu ton signe la première nuit.",
    "Garde ton second vote pour un jour où deux suspects se détachent.",
    "Fais ton signe discrètement, les loups cherchent à te trouver."] },
  'villager-villager': { rule: 'villageois-villageoise', goal: VILLAGE, tips: [
    "Tout le monde sait que tu es innocent. Prends la tête du débat.",
    "Tu es un bon choix de maire, propose-toi.",
    "Les loups te viseront. Partage tes soupçons chaque jour, au cas où."] },
  'gypsy': { goal: VILLAGE, tips: [
    "Joue comme une Voyante : informe le village sans te dévoiler trop tôt.",
    "Demande au meneur combien de fois tu peux utiliser ton pouvoir.",
    "Note les identités découvertes et compare-les aux votes."] },
  'rural-policeman': { goal: VILLAGE, tips: [
    "Tu rythmes la partie. Demande au meneur quand il attend ton signal.",
    "Ton rôle te donne la parole, sers-t'en pour relancer les plus silencieux.",
    "Pour le reste, enquête comme un villageois."] },
  'fallen-angel': { rule: 'ange', goal: 'Être éliminé au premier vote du village.', tips: [
    "Sois suspect, mais pas trop : un joueur qui veut mourir se voit vite.",
    "Une accusation maladroite marche mieux qu'un aveu.",
    "Si tu survis au premier vote, tu deviens un simple villageois."] },
  'abominable-sectarian': { rule: 'sectaire', goal: "Éliminer tous les joueurs de l'autre groupe.", tips: [
    "Retiens bien les deux groupes désignés par le meneur.",
    "Soutiens les accusations contre l'autre groupe sans les lancer toi-même.",
    "Vote parfois contre ton groupe pour ne pas montrer de logique."] },
  'shepherd': { rule: 'berger', goal: VILLAGE, tips: [
    "Un mouton dévoré désigne un loup. Place-les chez des joueurs différents.",
    "Tu n'as que trois moutons, chaque perte réduit tes prochaines vérifications.",
    "Croise tes résultats avec les votes avant d'accuser."] },
  'samurai': { rule: 'samourai', goal: VILLAGE, tips: [
    "Si tu frappes un innocent, tu meurs aussi. Attends d'avoir de vrais indices.",
    "Écoute les débats du jour avant de choisir ta cible de la nuit.",
    "Demande au meneur si tu peux passer ton tour sans frapper."] },
};

/** Règle détaillée du rôle, ou sa description courte s'il n'en a pas. Peut contenir du HTML écrit dans characterRules. */
export function getRoleRule(roleId: string): string {
  const ruleId = roleSheets[roleId]?.rule;
  return characterRules.find(r => r.id === ruleId)?.description
    ?? getCharacterById(roleId)?.description
    ?? '';
}
