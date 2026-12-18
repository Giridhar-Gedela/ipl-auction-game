import type { Player } from '../../shared/types';
import rawBotBrainPlayers from './bot_brain_players.json';

// Single source of truth built from ipl_ball_by_ball_2016_2026.csv + 2013–2026 IPL Auction CSVs
export const IPL_PLAYERS_DATA: Player[] = rawBotBrainPlayers as Player[];
