import type { BotPersonality, RoomTeam } from './types';

export interface FranchiseTemplate {
  id: string;
  code: string;
  name: string;
  city: string;
  primaryColor: string;
  accentColor: string;
}

export const FRANCHISE_TEMPLATES: FranchiseTemplate[] = [
  {
    id: 'team_csk',
    code: 'CSK',
    name: 'Chennai Super Kings',
    city: 'Chennai',
    primaryColor: '#FACC15',
    accentColor: '#FDE047',
  },
  {
    id: 'team_mi',
    code: 'MI',
    name: 'Mumbai Indians',
    city: 'Mumbai',
    primaryColor: '#0EA5E9',
    accentColor: '#7DD3FC',
  },
  {
    id: 'team_rcb',
    code: 'RCB',
    name: 'Royal Challengers Bengaluru',
    city: 'Bengaluru',
    primaryColor: '#EF4444',
    accentColor: '#FBBF24',
  },
  {
    id: 'team_kkr',
    code: 'KKR',
    name: 'Kolkata Knight Riders',
    city: 'Kolkata',
    primaryColor: '#A855F7',
    accentColor: '#FDE047',
  },
  {
    id: 'team_srh',
    code: 'SRH',
    name: 'Sunrisers Hyderabad',
    city: 'Hyderabad',
    primaryColor: '#F97316',
    accentColor: '#FDBA74',
  },
  {
    id: 'team_rr',
    code: 'RR',
    name: 'Rajasthan Royals',
    city: 'Jaipur',
    primaryColor: '#EC4899',
    accentColor: '#93C5FD',
  },
  {
    id: 'team_dc',
    code: 'DC',
    name: 'Delhi Capitals',
    city: 'Delhi',
    primaryColor: '#3B82F6',
    accentColor: '#F87171',
  },
  {
    id: 'team_pbks',
    code: 'PBKS',
    name: 'Punjab Kings',
    city: 'Mohali',
    primaryColor: '#DC2626',
    accentColor: '#FDE68A',
  },
  {
    id: 'team_gt',
    code: 'GT',
    name: 'Gujarat Titans',
    city: 'Ahmedabad',
    primaryColor: '#14B8A6',
    accentColor: '#F59E0B',
  },
  {
    id: 'team_lsg',
    code: 'LSG',
    name: 'Lucknow Super Giants',
    city: 'Lucknow',
    primaryColor: '#06B6D4',
    accentColor: '#FDBA74',
  },
];

export const FRANCHISE_OWNER_NAMES: Record<string, string> = {
  CSK: 'Kasi Viswanathan',
  MI: 'Akash Ambani',
  RCB: 'Prathmesh Mishra',
  KKR: 'Shah Rukh Khan',
  SRH: 'Kavya Maran',
  RR: 'Manoj Badale',
  DC: 'Parth Jindal',
  PBKS: 'Preity Zinta',
  GT: 'Vikram Solanki',
  LSG: 'Sanjiv Goenka',
};

export function getFranchiseOwnerName(code: string): string {
  return FRANCHISE_OWNER_NAMES[code.toUpperCase()] ?? `${code} Desk`;
}

export const BOT_PERSONALITY_META: Record<
  BotPersonality,
  { label: string; tag: string; description: string }
> = {
  taklu_uncle: {
    label: 'Aggressive',
    tag: 'Active Bidder',
    description: 'Backs key marquee targets decisively.',
  },
  panic_buyer: {
    label: 'Tactical',
    tag: 'Late Counter',
    description: 'Evaluates clock timing before countering.',
  },
  budget_miser: {
    label: 'Value',
    tag: 'Disciplined',
    description: 'Targets value depth across later sets.',
  },
  fanboy: {
    label: 'Balanced',
    tag: 'Core Builder',
    description: 'Builds balanced core around role needs.',
  },
};

export function createInitialTeams(startingPurseLakhs: number): RoomTeam[] {
  return FRANCHISE_TEMPLATES.map((tpl) => ({
    id: tpl.id,
    code: tpl.code,
    name: tpl.name,
    city: tpl.city,
    primaryColor: tpl.primaryColor,
    accentColor: tpl.accentColor,
    purseLakhs: startingPurseLakhs,
    startingPurseLakhs,
    ownerType: 'empty',
    ownerUserId: null,
    ownerName: 'Open Franchise',
    botProfile: null,
    passedCurrentPlayer: false,
    connected: false,
  }));
}
