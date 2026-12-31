import type { GamePlugin } from './types';
import { chainReactionPlugin } from './chain-reaction';
import { bluffPlugin } from './bluff';
// Grid Engine
import { schoolBingoPlugin } from './school-bingo';
import { dotsAndBoxesPlugin } from './dots-and-boxes';
import { minesweeperBattlePlugin } from './minesweeper-battle';
import { quoridorPlugin } from './quoridor';
import { ultimateTTTPlugin } from './ultimate-ttt';
import { onitamaPlugin } from './onitama';
import { sosPlugin } from './sos';
import { connect4Plugin } from './connect-4';
// Card Table Engine
import { gopsPlugin } from './gops';
import { jokerDonkeyPlugin } from './joker-donkey';
import { leastCountPlugin } from './least-count';
import { unoHousePlugin } from './uno-house';
import { callBreakPlugin } from './call-break';
import { dehlaPakadPlugin } from './dehla-pakad';
import { courtPiecePlugin } from './court-piece';
import { teenPattiPlugin } from './teen-patti';
import { sequencePlugin } from './sequence';
import { explodingKittensPlugin } from './exploding-kittens';
import { skullAndRosesPlugin } from './skull-and-roses';
import { jengaPlugin } from './jenga';
import { tacoCatPlugin } from './taco-cat';
import { coupPlugin } from './coup';
import { loveLetterPlugin } from './love-letter';
import { liarsDicePlugin } from './liars-dice';
import { hideAndSeekPlugin } from './hide-and-seek';
import { shadowStalkPlugin } from './shadow-stalk';
// Simultaneous Reveal Engine
import { handCricketPlugin } from './hand-cricket';
import { elemental3v3Plugin } from './elemental-3v3';
import { npatPlugin } from './npat';
// Board & Dice Engine
import { ludoPlugin } from './ludo';
import { snakesLaddersPlugin } from './snakes-ladders';
import { chowkaBaraPlugin } from './chowka-bara';
import { tambolaPlugin } from './tambola';
// 2D Physics Engine
import { penFightPlugin } from './pen-fight';
import { carromPlugin } from './carrom';
import { pocketTanksPlugin } from './pocket-tanks';
// Hidden Role & Party Engine
import { rajaMantriPlugin } from './raja-mantri';
import { silentUndercoverPlugin } from './silent-undercover';
import { hostelMafiaPlugin } from './hostel-mafia';
import { memeClashPlugin } from './meme-clash';
import { atlasPlugin } from './atlas';
import { chorPolicePlugin } from './chor-police';
// Word, Drawing & Strategy
import { drawAndGuessPlugin } from './draw-and-guess';
import { wordBombPlugin } from './word-bomb';
import { wordleRacePlugin } from './wordle-race';
import { snakeBattlePlugin } from './snake-battle';
// Taboo, Dumb Charades & Party Classics
import { tabooPlugin } from './taboo';
import { dumbCharadesPlugin } from './dumb-charades';
import { justOnePlugin } from './just-one';
import { passwordPlugin } from './password';
import { whoAmIPlugin } from './who-am-i';
import { twoTruthsLiePlugin } from './two-truths-lie';
import { antakshariHelperPlugin } from './antakshari-helper';
// Stage 2: Arcade Reflex, Timing & Brain (#56–#67)
import { sushiStackPlugin } from './sushi-stack';
import { silentTimerPlugin } from './silent-timer';
import { crocodileChompPlugin } from './crocodile-chomp';
import { trafficLightPlugin } from './traffic-light';
import { squaresAreaPlugin } from './squares-area';
import { orbitRingsPlugin } from './orbit-rings';
import { grabTheFishPlugin } from './grab-the-fish';
import { feedThePigeonPlugin } from './feed-the-pigeon';
import { smileysMemoryPlugin } from './smileys-memory';
import { memoryCardsPlugin } from './memory-cards';
import { fruitsReflexPlugin } from './fruits-reflex';
import { ninjaReflexPlugin } from './ninja-reflex';
// Stage 3: Selected Arena & Runner (#68–#69 ONLY)
import { sumoWrestlingPlugin } from './sumo-wrestling';
import { frogsPlugin } from './frogs';
// Stage 4: Sports & Tabletop (#70–#76)
import { footballChallengePlugin } from './football-challenge';
import { airHockeyPlugin } from './air-hockey';
import { pingPongPlugin } from './ping-pong';
import { ballPushPlugin } from './ball-push';
import { pinballPlugin } from './pinball';
import { miniGolfPlugin } from './mini-golf';
import { poolBilliardsPlugin } from './pool-billiards';
// Stage 3: Selected Arena & Runner (#68–#69 ONLY)
import { sumoWrestlingPlugin } from './sumo-wrestling';
import { frogsPlugin } from './frogs';
// Stage 4: Sports & Tabletop (#70–#76)
import { footballChallengePlugin } from './football-challenge';
import { airHockeyPlugin } from './air-hockey';
import { pingPongPlugin } from './ping-pong';
import { ballPushPlugin } from './ball-push';
import { pinballPlugin } from './pinball';
import { miniGolfPlugin } from './mini-golf';
import { poolBilliardsPlugin } from './pool-billiards';

/**
 * Modular Game Plugin Registry — ALL 76 GAMES REGISTERED!
 */
export const GAME_PLUGINS: GamePlugin[] = [
  chainReactionPlugin,
  bluffPlugin,
  // Grid
  schoolBingoPlugin,
  dotsAndBoxesPlugin,
  minesweeperBattlePlugin,
  quoridorPlugin,
  ultimateTTTPlugin,
  onitamaPlugin,
  sosPlugin,
  connect4Plugin,
  // Cards
  gopsPlugin,
  jokerDonkeyPlugin,
  leastCountPlugin,
  unoHousePlugin,
  callBreakPlugin,
  dehlaPakadPlugin,
  courtPiecePlugin,
  teenPattiPlugin,
  sequencePlugin,
  explodingKittensPlugin,
  skullAndRosesPlugin,
  jengaPlugin,
  tacoCatPlugin,
  coupPlugin,
  loveLetterPlugin,
  liarsDicePlugin,
  hideAndSeekPlugin,
  shadowStalkPlugin,
  // Simultaneous
  handCricketPlugin,
  elemental3v3Plugin,
  npatPlugin,
  // Board & Dice
  ludoPlugin,
  snakesLaddersPlugin,
  chowkaBaraPlugin,
  tambolaPlugin,
  // Physics
  penFightPlugin,
  carromPlugin,
  pocketTanksPlugin,
  // Hidden Role & Party
  rajaMantriPlugin,
  silentUndercoverPlugin,
  hostelMafiaPlugin,
  memeClashPlugin,
  atlasPlugin,
  chorPolicePlugin,
  // Word, Drawing & Arcade
  drawAndGuessPlugin,
  wordBombPlugin,
  wordleRacePlugin,
  snakeBattlePlugin,
  // Party Classics
  tabooPlugin,
  dumbCharadesPlugin,
  justOnePlugin,
  passwordPlugin,
  whoAmIPlugin,
  twoTruthsLiePlugin,
  antakshariHelperPlugin,
  // Stage 2: Arcade (#56–#67)
  sushiStackPlugin,
  silentTimerPlugin,
  crocodileChompPlugin,
  trafficLightPlugin,
  squaresAreaPlugin,
  orbitRingsPlugin,
  grabTheFishPlugin,
  feedThePigeonPlugin,
  smileysMemoryPlugin,
  memoryCardsPlugin,
  fruitsReflexPlugin,
  ninjaReflexPlugin,
  // Stage 3 (#68–#69)
  sumoWrestlingPlugin,
  frogsPlugin,
  // Stage 4 (#70–#76)
  footballChallengePlugin,
  airHockeyPlugin,
  pingPongPlugin,
  ballPushPlugin,
  pinballPlugin,
  miniGolfPlugin,
  poolBilliardsPlugin,
  // Stage 3 (#68–#69)
  sumoWrestlingPlugin,
  frogsPlugin,
  // Stage 4 (#70–#76)
  footballChallengePlugin,
  airHockeyPlugin,
  pingPongPlugin,
  ballPushPlugin,
  pinballPlugin,
  miniGolfPlugin,
  poolBilliardsPlugin,
];

export const GAME_PLUGIN_MAP = new Map<string, GamePlugin>(
  GAME_PLUGINS.map((plugin) => [plugin.id, plugin])
);

export function getGamePlugin(gameId: string): GamePlugin | undefined {
  return GAME_PLUGIN_MAP.get(gameId);
}
