import { Plane } from 'lucide-react';
import type { PlayerRole } from '../../shared/types';

export const ROLE_ICON_SRC: Record<PlayerRole, string> = {
  Bowler: '/icons/role-bowler.png',
  Batter: '/icons/role-batter.png',
  Wicketkeeper: '/icons/role-keeper.png',
  'All-Rounder': '/icons/role-allrounder.png',
};

export function RoleIcon({
  role,
  size = 18,
  className = '',
}: {
  role: PlayerRole;
  size?: number;
  className?: string;
}) {
  const src = ROLE_ICON_SRC[role] ?? ROLE_ICON_SRC.Batter;
  return (
    <img
      src={src}
      alt={role}
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={`object-contain shrink-0 select-none ${className}`}
    />
  );
}

export function OverseasFlightIcon({
  size = 13,
  className = '',
  showLabel = false,
}: {
  size?: number;
  className?: string;
  showLabel?: boolean;
}) {
  return (
    <span
      title="Overseas Player"
      aria-label="Overseas Player"
      className={`inline-flex items-center gap-1 text-[#E2C15A] shrink-0 ${className}`}
    >
      <Plane
        aria-hidden="true"
        style={{ width: size, height: size }}
        className="shrink-0 -rotate-12"
      />
      {showLabel && (
        <span className="text-[10px] font-bold tracking-wider uppercase leading-none">
          OS
        </span>
      )}
    </span>
  );
}
