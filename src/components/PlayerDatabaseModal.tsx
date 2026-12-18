import { useMemo, useState } from 'react';
import { Download, Plus, Search, Upload, X, RotateCcw } from 'lucide-react';
import type { Player, PlayerCategory, PlayerRole } from '../../shared/types';
import { SAMPLE_PLAYERS } from '../../shared/samplePlayers';
import {
  CSV_TEMPLATE,
  exportPlayersCsv,
  formatLakhs,
  getPlayerFanPulse,
  getPlayerFantasyPoints,
  parsePlayersCsv,
  SET_DISPLAY_ORDER,
} from '../game/rules';
import { PlayerSilhouettePortrait } from './TeamCrest';

interface PlayerDatabaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  players: Player[];
  onSavePlayers: (nextPlayers: Player[]) => Promise<void>;
  canEdit: boolean;
}

export function PlayerDatabaseModal({
  isOpen,
  onClose,
  players,
  onSavePlayers,
  canEdit,
}: PlayerDatabaseModalProps) {
  const [search, setSearch] = useState('');
  const [setFilter, setSetFilter] = useState<string>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [starFilter, setStarFilter] = useState<string>('ALL');
  const [showAddForm, setShowAddForm] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [newPlayer, setNewPlayer] = useState<{
    name: string;
    country: string;
    age: number;
    role: PlayerRole;
    category: PlayerCategory;
    starRating: 1 | 2 | 3 | 4 | 5;
    basePriceLakhs: number;
    battingRating: number;
    bowlingRating: number;
  }>({
    name: '',
    country: 'India',
    age: 25,
    role: 'Batter',
    category: 'Premium',
    starRating: 3,
    basePriceLakhs: 100,
    battingRating: 82,
    bowlingRating: 35,
  });

  const countries = useMemo(
    () => Array.from(new Set(players.map((p) => p.country))).sort(),
    [players],
  );

  const filtered = useMemo(() => {
    return players.filter((p) => {
      if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (setFilter !== 'ALL' && p.setCode !== setFilter) return false;
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (countryFilter !== 'ALL' && p.country !== countryFilter) return false;
      if (starFilter !== 'ALL' && String(p.starRating) !== starFilter) return false;
      return true;
    });
  }, [players, search, setFilter, roleFilter, countryFilter, starFilter]);

  if (!isOpen) return null;

  function triggerDownload(filename: string, content: string) {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const text = await file.text();
    const { players: parsed, errors } = parsePlayersCsv(text);
    if (parsed.length === 0) {
      setErrorMsg(errors[0] || 'No valid players found in CSV.');
      return;
    }
    await onSavePlayers(parsed);
    setStatusMsg(
      `Imported ${parsed.length} players from CSV${errors.length ? ` (${errors.length} rows skipped)` : ''}.`,
    );
    e.target.value = '';
  }

  async function handleAddPlayer(e: React.FormEvent) {
    e.preventDefault();
    if (!newPlayer.name.trim()) return;
    const overallRating = Math.round(
      newPlayer.role === 'All-Rounder'
        ? (newPlayer.battingRating + newPlayer.bowlingRating) / 2 + 5
        : Math.max(newPlayer.battingRating, newPlayer.bowlingRating) * 0.85 + 10,
    );
    const added: Player = {
      id: `custom_${Date.now()}`,
      name: newPlayer.name.trim(),
      country: newPlayer.country.trim() || 'India',
      age: newPlayer.age,
      role: newPlayer.role,
      battingStyle: 'Right-hand Bat',
      bowlingStyle: newPlayer.role === 'Wicketkeeper' ? 'Wicketkeeper' : 'Right-arm Medium',
      category: newPlayer.category,
      starRating: newPlayer.starRating,
      basePriceLakhs: newPlayer.basePriceLakhs,
      battingRating: newPlayer.battingRating,
      bowlingRating: newPlayer.bowlingRating,
      overallRating: Math.min(99, Math.max(40, overallRating)),
      isSample: false,
    };
    await onSavePlayers([added, ...players]);
    setNewPlayer({ ...newPlayer, name: '' });
    setShowAddForm(false);
    setStatusMsg(`Added ${added.name} to player pool.`);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="db-modal-title"
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl bg-[#111114] border border-zinc-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="db-modal-title" className="font-display text-2xl font-semibold text-zinc-100">
              Player Auction Database ({players.length} Players)
            </h2>
            <p className="text-xs text-zinc-400">
              Official IPL 2018–2026 CSV dataset · Auction Sets M1–USP, Fantasy Points &amp; Fan Pulse.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player database"
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-6 py-3.5 bg-[#09090B] border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2" />
              <input
                type="text"
                aria-label="Search player name"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player..."
                className="pl-9 pr-3 py-1.5 rounded-lg bg-[#111114] border border-zinc-800 text-xs text-zinc-100 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by auction set"
              value={setFilter}
              onChange={(e) => setSetFilter(e.target.value)}
              className="rounded-lg bg-[#111114] border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <option value="ALL">All Sets</option>
              {SET_DISPLAY_ORDER.map((code) => (
                <option key={code} value={code}>
                  Set {code}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-lg bg-[#111114] border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <option value="ALL">All Roles</option>
              <option value="Batter">Batter</option>
              <option value="Bowler">Bowler</option>
              <option value="All-Rounder">All-Rounder</option>
              <option value="Wicketkeeper">Wicketkeeper</option>
            </select>

            <select
              aria-label="Filter by country"
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="rounded-lg bg-[#111114] border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <option value="ALL">All Countries</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by star rating"
              value={starFilter}
              onChange={(e) => setStarFilter(e.target.value)}
              className="rounded-lg bg-[#111114] border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <option value="ALL">All Stars</option>
              {[5, 4, 3, 2, 1].map((s) => (
                <option key={s} value={String(s)}>
                  {s} Star
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => triggerDownload('ipl_auction_template.csv', CSV_TEMPLATE)}
              className="px-3 py-1.5 rounded-lg bg-[#111114] border border-zinc-800 text-xs font-medium text-zinc-200 hover:border-zinc-700 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              CSV Template
            </button>

            <button
              type="button"
              onClick={() => triggerDownload('ipl_auction_players.csv', exportPlayersCsv(players))}
              className="px-3 py-1.5 rounded-lg bg-[#111114] border border-zinc-800 text-xs font-medium text-zinc-200 hover:border-zinc-700 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
              Export CSV
            </button>

            {canEdit && (
              <>
                <label className="px-3 py-1.5 rounded-lg bg-[#18181D] border border-zinc-700 text-xs font-medium text-zinc-200 hover:border-[#D4AF37]/60 cursor-pointer flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Import CSV
                  <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="hidden" />
                </label>

                <button
                  type="button"
                  onClick={() => setShowAddForm((v) => !v)}
                  className="px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] text-[#09090B] text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Player
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await onSavePlayers(SAMPLE_PLAYERS);
                    setStatusMsg('Restored default 300 IPL 2018–2026 CSV players.');
                  }}
                  title="Reset to default 300 IPL players"
                  className="p-1.5 rounded-lg bg-[#111114] border border-zinc-800 text-zinc-300 hover:text-zinc-100"
                  aria-label="Reset to default IPL CSV players"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {(statusMsg || errorMsg) && (
          <div
            className={`px-6 py-2 text-xs ${
              errorMsg ? 'bg-rose-950/60 text-rose-200' : 'bg-emerald-950/60 text-emerald-200'
            }`}
          >
            {errorMsg || statusMsg}
          </div>
        )}

        {showAddForm && canEdit && (
          <form
            onSubmit={handleAddPlayer}
            className="px-6 py-4 bg-[#16161B] border-b border-zinc-800 grid sm:grid-cols-5 gap-3 text-xs"
          >
            <input
              type="text"
              required
              placeholder="Player Name"
              value={newPlayer.name}
              onChange={(e) => setNewPlayer({ ...newPlayer, name: e.target.value })}
              className="rounded-md bg-[#09090B] border border-zinc-800 px-2.5 py-1.5 text-zinc-100"
            />
            <input
              type="text"
              placeholder="Country"
              value={newPlayer.country}
              onChange={(e) => setNewPlayer({ ...newPlayer, country: e.target.value })}
              className="rounded-md bg-[#09090B] border border-zinc-800 px-2.5 py-1.5 text-zinc-100"
            />
            <select
              value={newPlayer.role}
              onChange={(e) => setNewPlayer({ ...newPlayer, role: e.target.value as PlayerRole })}
              className="rounded-md bg-[#09090B] border border-zinc-800 px-2.5 py-1.5 text-zinc-100"
            >
              <option value="Batter">Batter</option>
              <option value="Bowler">Bowler</option>
              <option value="All-Rounder">All-Rounder</option>
              <option value="Wicketkeeper">Wicketkeeper</option>
            </select>
            <select
              value={newPlayer.starRating}
              onChange={(e) =>
                setNewPlayer({
                  ...newPlayer,
                  starRating: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                })
              }
              className="rounded-md bg-[#09090B] border border-zinc-800 px-2.5 py-1.5 text-zinc-100"
            >
              {[5, 4, 3, 2, 1].map((s) => (
                <option key={s} value={s}>
                  {s} Star
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                min={20}
                step={10}
                value={newPlayer.basePriceLakhs}
                onChange={(e) =>
                  setNewPlayer({ ...newPlayer, basePriceLakhs: Number(e.target.value) })
                }
                placeholder="Base (L)"
                className="w-24 rounded-md bg-[#09090B] border border-zinc-800 px-2 py-1.5 text-zinc-100 font-mono-tabular"
              />
              <button
                type="submit"
                className="flex-1 rounded-md bg-[#D4AF37] text-[#09090B] font-semibold px-3 py-1.5"
              >
                Save
              </button>
            </div>
          </form>
        )}

        {/* Table */}
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#09090B] text-zinc-400 sticky top-0 border-b border-zinc-800">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Player</th>
                <th className="py-2.5 px-3 font-semibold">Set</th>
                <th className="py-2.5 px-3 font-semibold">Country</th>
                <th className="py-2.5 px-3 font-semibold">Role</th>
                <th className="py-2.5 px-3 font-semibold text-right">Base Price</th>
                <th className="py-2.5 px-3 font-semibold text-right">Fantasy Pts</th>
                <th className="py-2.5 px-3 font-semibold text-right">Fan Pulse</th>
                <th className="py-2.5 px-4 font-semibold text-right">MAT · RUNS · WKTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-zinc-900/60">
                  <td className="py-2 px-4 font-medium text-zinc-100">
                    <div className="flex items-center gap-2.5">
                      <PlayerSilhouettePortrait player={p} size="sm" priority={false} />
                      <span>{p.name}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono-tabular text-[#E2C15A]">
                    {p.setCode ?? p.category}
                  </td>
                  <td className="py-2.5 px-3 text-zinc-300">{p.country}</td>
                  <td className="py-2.5 px-3 text-zinc-300">{p.role}</td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular text-zinc-200">
                    {formatLakhs(p.basePriceLakhs)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-[#D4AF37]">
                    {getPlayerFantasyPoints(p).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular text-rose-300">
                    {getPlayerFanPulse(p)}/100
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular text-zinc-400">
                    {p.matches ?? '-'} · {p.runs ?? '-'} · {p.wickets ?? '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div className="py-12 text-center text-sm text-zinc-400">
              No players match your active filters.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
