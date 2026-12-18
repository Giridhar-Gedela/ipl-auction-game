import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Crown,
  Download,
  Flame,
  Play,
  RotateCcw,
  Trophy,
  Users,
} from 'lucide-react';
import type { AuctionRoom } from '../../shared/types';
import {
  computeFinalAwards,
  formatLakhs,
  getPlayerFanPulse,
  getPlayerFantasyPoints,
  getTradeReadiness,
} from '../game/rules';
import { TeamCrest } from './TeamCrest';

interface ResultsDashboardProps {
  room: AuctionRoom;
  isHost: boolean;
  onPlayAgain: () => void;
  onStartTrade: () => Promise<void>;
  onStartSeason: () => Promise<void>;
  onBackHome: () => void;
}

export function ResultsDashboard({
  room,
  isHost,
  onPlayAgain,
  onStartTrade,
  onStartSeason,
  onBackHome,
}: ResultsDashboardProps) {
  const report = useMemo(() => {
    const soldIds = new Set(room.purchases.map((p) => p.playerId));
    const unsoldPlayers = room.players.filter((p) => !soldIds.has(p.id));
    return computeFinalAwards(room.teams, room.purchases, unsoldPlayers);
  }, [room]);

  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    report.bestOverallWinner?.teamId ?? room.teams[0]?.id ?? '',
  );
  const [busyAction, setBusyAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const tradeReadiness = useMemo(() => getTradeReadiness(room), [room]);

  const activeSquadReport =
    report.leaderboard.find((r) => r.teamId === selectedTeamId) ?? report.leaderboard[0];

  const seasonChampion = useMemo(() => {
    const champId = room.seasonState?.championTeamId;
    if (!champId) return null;
    return room.teams.find((t) => t.id === champId) ?? null;
  }, [room.seasonState?.championTeamId, room.teams]);

  function handleExportJson() {
    const blob = new Blob([JSON.stringify({ roomCode: room.code, report }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ipl_auction_${room.code}_results.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleSaveRoomSnapshot() {
    const blob = new Blob([JSON.stringify(room, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `the_bidding_room_${room.code}_save.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-800/80 bg-[#09090B]/95 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Trophy className="w-6 h-6 text-[#D4AF37]" />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-50">
              Final Auction Results &amp; IPL Season Table
            </h1>
            <p className="text-xs text-zinc-400">
              Room {room.code} · {room.purchases.length} Players Signed · Fantasy Points, Fan Pulse &amp; 14-Match Simulation
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isHost && (
            <>
              <button
                type="button"
                disabled={busyAction || !tradeReadiness.ready}
                title={
                  tradeReadiness.ready
                    ? 'Open Trade Window'
                    : `All active teams need ${tradeReadiness.required}+ players before trading (${tradeReadiness.incompleteTeams.length} short)`
                }
                onClick={async () => {
                  setActionError(null);
                  setBusyAction(true);
                  try {
                    await onStartTrade();
                  } catch (err) {
                    setActionError((err as Error).message);
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-[#111114] border border-zinc-700 hover:border-[#D4AF37] text-xs font-semibold text-zinc-100 flex items-center gap-1.5 whitespace-nowrap disabled:opacity-45"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                {tradeReadiness.ready
                  ? 'Enter Trade Window'
                  : `Trade Locked (${tradeReadiness.incompleteTeams.length} Short)`}
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true);
                  try {
                    await onStartSeason();
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] text-[#09090B] font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Start Match Planner / IPL Season
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleSaveRoomSnapshot}
            className="px-3.5 py-2 rounded-lg bg-[#111114] border border-zinc-800 hover:border-zinc-700 text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
            Save Room (.json)
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3.5 py-2 rounded-lg bg-[#111114] border border-zinc-800 hover:border-zinc-700 text-xs font-medium text-zinc-200 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-zinc-400" />
            Export Results
          </button>
          {isHost && (
            <button
              type="button"
              onClick={onPlayAgain}
              className="px-3.5 py-2 rounded-lg bg-[#18181D] hover:bg-zinc-800 border border-zinc-700 text-zinc-100 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Play Again
            </button>
          )}
          <button
            type="button"
            onClick={onBackHome}
            className="px-3.5 py-2 rounded-lg bg-[#18181D] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-medium text-xs whitespace-nowrap"
          >
            Home
          </button>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 space-y-6">
        {actionError && (
          <div className="rounded-xl bg-rose-950/60 border border-rose-700/70 px-4 py-3 text-xs text-rose-200">
            {actionError}
          </div>
        )}
        {!tradeReadiness.ready && (
          <div className="rounded-xl bg-[#111114] border border-zinc-800 px-4 py-2.5 text-xs text-zinc-400">
            Trade Window unlocks once every active team buys at least{' '}
            <span className="text-[#D4AF37] font-semibold font-mono-tabular">
              {tradeReadiness.required}
            </span>{' '}
            players ({tradeReadiness.incompleteTeams.map((t) => `${t.teamCode} ${t.have}/${t.required}`).join(' · ')}).
          </div>
        )}
        {seasonChampion && (
          <section className="rounded-xl bg-[#111114] border border-[#D4AF37]/70 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <TeamCrest code={seasonChampion.code} color={seasonChampion.primaryColor} size={42} />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D4AF37]">
                  Season {room.seasonState?.seasonNumber ?? 1} Champion
                </p>
                <p className="font-display text-xl font-bold text-zinc-50">
                  {seasonChampion.name}
                </p>
              </div>
            </div>
            <span className="text-xs text-zinc-400">
              Full Season Played · Ready for Trade Window or Next Season
            </span>
          </section>
        )}

        {/* Top Hero Crowns: Best Overall Winner & Hottest Franchise */}
        {!report.bestOverallWinner && !report.hottestFranchise ? (
          <section className="rounded-xl bg-[#111114] border border-zinc-800 p-6 text-center space-y-2">
            <p className="font-display text-2xl font-bold text-zinc-100">
              No Signings Completed Yet
            </p>
            <p className="text-xs text-zinc-400">
              Complete at least one player sale to crown the Best Overall Winner, Hottest Franchise, and Season Awards.
            </p>
          </section>
        ) : (
        <section className="grid md:grid-cols-2 gap-4">
          {report.bestOverallWinner && (
            <div className="rounded-xl bg-[#111114] border border-[#D4AF37]/60 p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <TeamCrest
                    code={report.bestOverallWinner.teamCode}
                    color={report.bestOverallWinner.primaryColor}
                    size={50}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5" />
                      Best Overall Team · Auction Winner
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-50 truncate mt-0.5">
                      {report.bestOverallWinner.teamName}
                    </h2>
                    <p className="text-xs text-zinc-400">
                      {report.bestOverallWinner.ownerName} · {report.bestOverallWinner.squadCount}{' '}
                      Players · Purse Left {formatLakhs(report.bestOverallWinner.remainingPurseLakhs)}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] text-zinc-400">Composite</p>
                  <p className="font-mono-tabular text-3xl font-bold text-[#D4AF37]">
                    {report.bestOverallWinner.compositeScore}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-zinc-800 text-xs">
                <div className="rounded-lg bg-[#09090B] border border-zinc-800/80 p-2.5">
                  <span className="text-[11px] text-zinc-500">Fantasy Pts (50%)</span>
                  <div className="font-mono-tabular text-sm font-bold text-zinc-100 mt-0.5">
                    {report.bestOverallWinner.totalFantasyPoints.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg bg-[#09090B] border border-zinc-800/80 p-2.5">
                  <span className="text-[11px] text-zinc-500">Balance (30%)</span>
                  <div className="font-mono-tabular text-sm font-bold text-emerald-400 mt-0.5">
                    {report.bestOverallWinner.squadBalanceScore}/100
                  </div>
                </div>
                <div className="rounded-lg bg-[#09090B] border border-zinc-800/80 p-2.5">
                  <span className="text-[11px] text-zinc-500">Purse Eff. (20%)</span>
                  <div className="font-mono-tabular text-sm font-bold text-zinc-200 mt-0.5">
                    {report.bestOverallWinner.purseEfficiencyScore}/100
                  </div>
                </div>
              </div>
            </div>
          )}

          {report.hottestFranchise && (
            <div className="rounded-xl bg-[#111114] border border-zinc-800 p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <TeamCrest
                    code={report.hottestFranchise.teamCode}
                    color={report.hottestFranchise.primaryColor}
                    size={50}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-400 flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5" />
                      Most Loved · Hottest Franchise
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-50 truncate mt-0.5">
                      {report.hottestFranchise.teamName}
                    </h2>
                    <p className="text-xs text-zinc-400">
                      {report.hottestFranchise.ownerName} · {report.hottestFranchise.squadCount}{' '}
                      Fan Icons Signed
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] text-zinc-400">Total Fan Pulse</p>
                  <p className="font-mono-tabular text-3xl font-bold text-rose-400">
                    {report.hottestFranchise.totalFanPulse.toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-zinc-800 text-xs">
                <div className="rounded-lg bg-[#09090B] border border-zinc-800/80 p-2.5">
                  <span className="text-[11px] text-zinc-500">Avg Fan Pulse</span>
                  <div className="font-mono-tabular text-sm font-bold text-zinc-100 mt-0.5">
                    {report.hottestFranchise.avgFanPulse.toFixed(1)}/10
                  </div>
                </div>
                <div className="rounded-lg bg-[#09090B] border border-zinc-800/80 p-2.5">
                  <span className="text-[11px] text-zinc-500">Fantasy Total</span>
                  <div className="font-mono-tabular text-sm font-bold text-[#D4AF37] mt-0.5">
                    {report.hottestFranchise.totalFantasyPoints.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg bg-[#09090B] border border-zinc-800/80 p-2.5">
                  <span className="text-[11px] text-zinc-500">Spent</span>
                  <div className="font-mono-tabular text-sm font-bold text-zinc-200 mt-0.5">
                    {formatLakhs(report.hottestFranchise.totalSpentLakhs)}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
        )}

        {/* Season Awards Grid */}
        <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-[#111114] border border-emerald-800/50 p-4">
            <p className="text-xs text-emerald-400 font-semibold">Biggest Steal</p>
            <p className="font-display text-2xl font-bold text-zinc-50 mt-1 truncate">
              {report.biggestSteal?.purchase.player.name ?? 'None'}
            </p>
            <p className="text-xs text-zinc-400 font-mono-tabular mt-1">
              {report.biggestSteal
                ? `${formatLakhs(report.biggestSteal.purchase.priceLakhs)} · ${getPlayerFantasyPoints(report.biggestSteal.purchase.player)}/100 FP · ${report.biggestSteal.purchase.teamCode}`
                : 'No purchases'}
            </p>
          </div>

          <div className="rounded-xl bg-[#111114] border border-rose-900/50 p-4">
            <p className="text-xs text-rose-400 font-semibold">Worst Overpay</p>
            <p className="font-display text-2xl font-bold text-zinc-50 mt-1 truncate">
              {report.worstOverpay?.purchase.player.name ?? 'None'}
            </p>
            <p className="text-xs text-zinc-400 font-mono-tabular mt-1">
              {report.worstOverpay
                ? `${formatLakhs(report.worstOverpay.purchase.priceLakhs)} · ${report.worstOverpay.overpayLakhs >= 0 ? `+${formatLakhs(report.worstOverpay.overpayLakhs)} over` : 'Below fair value'} · ${report.worstOverpay.purchase.teamCode}`
                : 'No purchases'}
            </p>
          </div>

          <div className="rounded-xl bg-[#111114] border border-[#D4AF37]/40 p-4">
            <p className="text-xs text-[#D4AF37] font-semibold">Highest Fantasy Point Squad</p>
            <p className="font-display text-2xl font-bold text-zinc-50 mt-1 truncate">
              {report.highestFantasySquad?.teamName ?? 'None'}
            </p>
            <p className="text-xs text-zinc-400 font-mono-tabular mt-1">
              {report.highestFantasySquad
                ? `${report.highestFantasySquad.totalFantasyPoints.toLocaleString()} FP · Avg ${report.highestFantasySquad.avgFantasyPoints}/100`
                : 'No squads yet'}
            </p>
          </div>

          <div className="rounded-xl bg-[#111114] border border-zinc-800/90 p-4">
            <p className="text-xs text-zinc-300 font-semibold">Hottest Fan Pulse Squad</p>
            <p className="font-display text-2xl font-bold text-zinc-50 mt-1 truncate">
              {report.hottestFanPulseSquad?.teamName ?? 'None'}
            </p>
            <p className="text-xs text-zinc-400 font-mono-tabular mt-1">
              {report.hottestFanPulseSquad
                ? `${report.hottestFanPulseSquad.totalFanPulse.toLocaleString()} Pulse · Avg ${report.hottestFanPulseSquad.avgFanPulse.toFixed(1)}/10`
                : 'No squads yet'}
            </p>
          </div>
        </section>

        {/* Full 10-Team IPL-Style Points Table + Fan Pulse Leaderboard */}
        <section className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-xl bg-[#111114] border border-zinc-800/90 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold text-zinc-100 flex items-center gap-2">
                <Award className="w-5 h-5 text-[#D4AF37]" />
                IPL Season Points Table (14 Matches)
              </h2>
              <span className="text-[11px] text-zinc-500">Click row to inspect squad</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#09090B] text-zinc-400 border-b border-zinc-800">
                  <tr>
                    <th className="py-2.5 px-4">Pos</th>
                    <th className="py-2.5 px-3">Team</th>
                    <th className="py-2.5 px-2.5 text-right">P</th>
                    <th className="py-2.5 px-2.5 text-right">W</th>
                    <th className="py-2.5 px-2.5 text-right">L</th>
                    <th className="py-2.5 px-2.5 text-right">Pts</th>
                    <th className="py-2.5 px-3 text-right">NRR</th>
                    <th className="py-2.5 px-3 text-right">Fantasy Score</th>
                    <th className="py-2.5 px-4 text-right">Fan Pulse</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {report.pointsTable.map((row) => (
                    <tr
                      key={row.teamId}
                      onClick={() => setSelectedTeamId(row.teamId)}
                      className={`cursor-pointer transition-colors ${
                        activeSquadReport?.teamId === row.teamId
                          ? 'bg-[#D4AF37]/10'
                          : row.position <= 4
                            ? 'bg-emerald-950/[0.12] hover:bg-zinc-900/60'
                            : 'hover:bg-zinc-900/60'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono-tabular font-bold text-[#D4AF37]">
                        {row.position}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-zinc-100">
                        <div className="flex items-center gap-2">
                          <TeamCrest code={row.teamCode} color={row.primaryColor} size={24} />
                          <span className="truncate">{row.teamName}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-tabular text-zinc-400">
                        {row.played}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-tabular text-zinc-200">
                        {row.won}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-tabular text-zinc-400">
                        {row.lost}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-tabular font-bold text-zinc-50">
                        {row.points}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono-tabular ${
                          row.netRunRate >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {row.netRunRate >= 0 ? `+${row.netRunRate.toFixed(3)}` : row.netRunRate.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular text-[#E2C15A] font-semibold">
                        {row.fantasyScore.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-zinc-200">
                        {row.fanPulse.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Col: Team Fan Pulse Leaderboard + Franchise Strategy Honors */}
          <div className="lg:col-span-4 space-y-5">
            <div className="rounded-xl bg-[#111114] border border-zinc-800/90 p-5 space-y-3">
              <h2 className="font-display text-lg font-semibold text-zinc-100 flex items-center gap-2">
                <Flame className="w-4 h-4 text-rose-400" />
                Team Fan Pulse Leaderboard
              </h2>
              <div className="space-y-2">
                {report.fanPulseLeaderboard.slice(0, 6).map((team, idx) => (
                  <button
                    key={team.teamId}
                    type="button"
                    onClick={() => setSelectedTeamId(team.teamId)}
                    className="w-full text-left flex items-center justify-between gap-2 rounded-lg bg-[#09090B] border border-zinc-800/80 hover:border-zinc-700 px-3 py-2 text-xs transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-tabular font-bold text-zinc-500 w-4">
                        {idx + 1}
                      </span>
                      <TeamCrest code={team.teamCode} color={team.primaryColor} size={22} />
                      <span className="font-semibold text-zinc-200 truncate">{team.teamCode}</span>
                      <span className="text-[11px] text-zinc-500 truncate">
                        ({team.squadCount} ply)
                      </span>
                    </div>
                    <span className="font-mono-tabular font-semibold text-rose-300 shrink-0">
                      {team.totalFanPulse.toLocaleString()} ({team.avgFanPulse.toFixed(1)}/10)
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#111114] border border-zinc-800/90 p-5 space-y-3">
              <h2 className="font-display text-lg font-semibold text-zinc-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#D4AF37]" />
                Franchise Strategy Honors
              </h2>
              <div className="space-y-2">
                {report.bestOverallWinner && (
                  <div className="text-xs bg-[#09090B] rounded-lg p-2.5 border border-zinc-800">
                    <span className="font-semibold text-[#D4AF37]">Most Balanced Build:</span>{' '}
                    <span className="text-zinc-100 font-semibold">
                      {report.bestOverallWinner.teamName}
                    </span>
                    <p className="text-zinc-400 mt-0.5">
                      Balance score {report.bestOverallWinner.squadBalanceScore}/100 across{' '}
                      {report.bestOverallWinner.squadCount} signings.
                    </p>
                  </div>
                )}
                {report.mostDisciplinedTeam && (
                  <div className="text-xs bg-[#09090B] rounded-lg p-2.5 border border-zinc-800">
                    <span className="font-semibold text-emerald-400">Smartest Purse Control:</span>{' '}
                    <span className="text-zinc-100 font-semibold">
                      {report.mostDisciplinedTeam.teamName}
                    </span>
                    <p className="text-zinc-400 mt-0.5">
                      {formatLakhs(report.mostDisciplinedTeam.remainingPurseLakhs)} retained with{' '}
                      {report.mostDisciplinedTeam.totalFantasyPoints.toLocaleString()} FP.
                    </p>
                  </div>
                )}
                {report.biggestOverpayer && (
                  <div className="text-xs bg-[#09090B] rounded-lg p-2.5 border border-zinc-800">
                    <span className="font-semibold text-rose-400">Aggressive Bidder:</span>{' '}
                    <span className="text-zinc-100 font-semibold">
                      {report.biggestOverpayer.teamName}
                    </span>
                    <p className="text-zinc-400 mt-0.5">
                      Bid {formatLakhs(report.biggestOverpayer.overpayLakhs)} above baseline in marquee battles.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Complete Squad Inspector */}
        {activeSquadReport && (
          <section className="rounded-xl bg-[#111114] border border-zinc-800/90 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-3">
                <TeamCrest
                  code={activeSquadReport.teamCode}
                  color={activeSquadReport.primaryColor}
                  size={44}
                />
                <div>
                  <h2 className="font-display text-2xl font-semibold text-zinc-100">
                    {activeSquadReport.teamName} Squad ({activeSquadReport.squadCount} Players)
                  </h2>
                  <p className="text-xs text-zinc-400 font-mono-tabular">
                    Composite {activeSquadReport.compositeScore} · Fantasy{' '}
                    {activeSquadReport.totalFantasyPoints.toLocaleString()} · Fan Pulse{' '}
                    {activeSquadReport.totalFanPulse.toLocaleString()} ({activeSquadReport.avgFanPulse.toFixed(1)}/10) ·
                    Balance {activeSquadReport.squadBalanceScore}
                  </p>
                </div>
              </div>
              <div className="text-right font-mono-tabular">
                <p className="text-xs text-zinc-400">Remaining Purse</p>
                <p className="text-lg font-bold text-emerald-400">
                  {formatLakhs(activeSquadReport.remainingPurseLakhs)}
                </p>
              </div>
            </div>

            {activeSquadReport.purchases.length === 0 ? (
              <p className="text-sm text-zinc-400 py-4">No players signed by this franchise.</p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {activeSquadReport.purchases.map((pur) => (
                  <div
                    key={pur.id}
                    className="rounded-lg bg-[#09090B] border border-zinc-800 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-100 truncate flex items-center gap-1.5">
                        <span className="truncate">{pur.player.name}</span>
                        {pur.isRtm && (
                          <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[9px] font-bold text-[#E2C15A] shrink-0">
                            RTM
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-zinc-400 font-mono-tabular">
                        {pur.player.setCode ?? pur.player.category} · {pur.player.role} ·{' '}
                        {getPlayerFantasyPoints(pur.player)}/100 FP · Pulse{' '}
                        {getPlayerFanPulse(pur.player).toFixed(1)}/10
                      </p>
                    </div>
                    <span className="font-mono-tabular text-xs font-bold text-[#D4AF37] shrink-0">
                      {formatLakhs(pur.priceLakhs)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
