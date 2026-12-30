import type { GamePlugin } from './types';
import { chainReactionPlugin } from './chain-reaction';
import { bluffPlugin } from './bluff';
// Wave 1 — Grid Engine (#1–#10)
import { schoolBingoPlugin } from './school-bingo';
import { dotsAndBoxesPlugin } from './dots-and-boxes';
import { minesweeperBattlePlugin } from './minesweeper-battle';
import { quoridorPlugin } from './quoridor';
import { colourFloodPlugin } from './colour-flood';
import { ultimateTTTPlugin } from './ultimate-ttt';
import { onitamaPlugin } from './onitama';
import { sosPlugin } from './sos';
import { connect4Plugin } from './connect-4';
import { microTacticsPlugin } from './micro-tactics';
// Wave 2 — Card Table Engine (#11–#20)
import { bhabhiPlugin } from './bhabhi';
import { jokerDonkeyPlugin } from './joker-donkey';
import { leastCountPlugin } from './least-count';
import { unoHousePlugin } from './uno-house';
import { sattePeSattaPlugin } from './satte-pe-satta';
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
// Wave 3 — Simultaneous Reveal Engine (#21–#24)
import { handCricketPlugin } from './hand-cricket';
import { trumpCardsPlugin } from './trump-cards';
import { elemental3v3Plugin } from './elemental-3v3';
import { npatPlugin } from './npat';
// Wave 4 — Board & Dice Engine (#25–#29)
import { ludoPlugin } from './ludo';
import { snakesLaddersPlugin } from './snakes-ladders';
import { businessIndiaPlugin } from './business-india';
import { chowkaBaraPlugin } from './chowka-bara';
import { tambolaPlugin } from './tambola';
// Wave 5 — 2D Physics Engine (#30–#32)
import { penFightPlugin } from './pen-fight';
import { carromPlugin } from './carrom';
import { pocketTanksPlugin } from './pocket-tanks';
// Wave 6 — Hidden Role & Party Engine (#33–#38)
import { rajaMantriPlugin } from './raja-mantri';
import { silentUndercoverPlugin } from './silent-undercover';
import { hostelMafiaPlugin } from './hostel-mafia';
import { memeClashPlugin } from './meme-clash';
import { atlasPlugin } from './atlas';
import { chorPolicePlugin } from './chor-police';
// Wave 7 — Word, Drawing & Quick Strategy (#39–#44)
import { drawAndGuessPlugin } from './draw-and-guess';
import { wordBombPlugin } from './word-bomb';
import { wordleRacePlugin } from './wordle-race';
import { battleshipPlugin } from './battleship';
import { othelloPlugin } from './othello';
import { snakeBattlePlugin } from './snake-battle';
// Wave 8 — Taboo, Dumb Charades & Party Classics (#45–#51)
import { tabooPlugin } from './taboo';
import { dumbCharadesPlugin } from './dumb-charades';
import { justOnePlugin } from './just-one';
import { passwordPlugin } from './password';
import { whoAmIPlugin } from './who-am-i';
import { twoTruthsLiePlugin } from './two-truths-lie';
import { antakshariHelperPlugin } from './antakshari-helper';

/**
 * Modular Game Plugin Registry — ALL 61 GAMES REGISTERED!
 * (2 core + 51 Waves 1–8 + Exploding Kittens, Skull & Roses, Jenga, Taco Cat, Coup, Love Letter, Liar's Dice, Neon Hide & Seek)
 */
export const GAME_PLUGINS: GamePlugin[] = [
  chainReactionPlugin,
  bluffPlugin,
  // Wave 1 — Grid Engine (#1–#10)
  schoolBingoPlugin,
  dotsAndBoxesPlugin,
  minesweeperBattlePlugin,
  quoridorPlugin,
  colourFloodPlugin,
  ultimateTTTPlugin,
  onitamaPlugin,
  sosPlugin,
  connect4Plugin,
  microTacticsPlugin,
  // Wave 2 — Card Table Engine (#11–#20)
  bhabhiPlugin,
  jokerDonkeyPlugin,
  leastCountPlugin,
  unoHousePlugin,
  sattePeSattaPlugin,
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
  // Wave 3 — Simultaneous Reveal Engine (#21–#24)
  handCricketPlugin,
  trumpCardsPlugin,
  elemental3v3Plugin,
  npatPlugin,
  // Wave 4 — Board & Dice Engine (#25–#29)
  ludoPlugin,
  snakesLaddersPlugin,
  businessIndiaPlugin,
  chowkaBaraPlugin,
  tambolaPlugin,
  // Wave 5 — 2D Physics Engine (#30–#32)
  penFightPlugin,
  carromPlugin,
  pocketTanksPlugin,
  // Wave 6 — Hidden Role & Party Engine (#33–#38)
  rajaMantriPlugin,
  silentUndercoverPlugin,
  hostelMafiaPlugin,
  memeClashPlugin,
  atlasPlugin,
  chorPolicePlugin,
  // Wave 7 — Word, Drawing & Quick Strategy (#39–#44)
  drawAndGuessPlugin,
  wordBombPlugin,
  wordleRacePlugin,
  battleshipPlugin,
  othelloPlugin,
  snakeBattlePlugin,
  // Wave 8 — Taboo, Dumb Charades & Party Classics (#45–#51)
  tabooPlugin,
  dumbCharadesPlugin,
  justOnePlugin,
  passwordPlugin,
  whoAmIPlugin,
  twoTruthsLiePlugin,
  antakshariHelperPlugin,
];

export const GAME_PLUGIN_MAP = new Map<string, GamePlugin>(
  GAME_PLUGINS.map((plugin) => [plugin.id, plugin])
);

export function getGamePlugin(gameId: string): GamePlugin | undefined {
  return GAME_PLUGIN_MAP.get(gameId);
}
