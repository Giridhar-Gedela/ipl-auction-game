import type { Player } from './types';
import { IPL_PLAYERS_DATA } from '../src/data/playersData';

// Single source of truth generated from public/assets/aistudio/ipl_players_2018_2026-v5_04b55e42.csv
export const SAMPLE_PLAYERS: Player[] = IPL_PLAYERS_DATA;
export const DEFAULT_IPL_PLAYERS: Player[] = IPL_PLAYERS_DATA;
