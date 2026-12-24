'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  Trophy,
  Swords,
  Lock,
  Calendar,
  TrendingUp,
  TrendingDown,
  Clock,
  ShieldCheck,
  Award,
  LogIn,
  RefreshCw,
} from 'lucide-react';

// Konfigurasi Supabase (mandiri agar berjalan mulus di Preview maupun Vercel)
const supabaseUrl =
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_URL) ||
  'https://zhahwminquhywhdbzopi.supabase.co';
const supabaseAnonKey =
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
  'sb_publishable_0kvwkE_6O5y7dWlQHu9SAQ_C4ICiQJw';

// Membaca sesi login Supabase dari localStorage
function getSupabaseSession() {
  if (typeof window === 'undefined') return null;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && /^sb-.*-auth-token$/.test(key)) {
        const parsed = JSON.parse(window.localStorage.getItem(key) || 'null');
        if (parsed?.access_token) return parsed;
      }
    }
  } catch (err) {
    console.warn('Gagal membaca sesi Supabase:', err);
  }
  return null;
}

// Helper ringan untuk request ke Supabase PostgREST API
async function supabaseRequest(path) {
  const session = getSupabaseSession();
  const headers = {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${session?.access_token || supabaseAnonKey}`,
    'Content-Type': 'application/json',
  };

  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers });
  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      errMsg = errJson.message || errJson.error_description || errMsg;
    } catch (_) {}
    return { data: null, error: new Error(errMsg) };
  }

  const text = await res.text();
  return { data: text ? JSON.parse(text) : null, error: null };
}

// Menentukan label ronde berdasarkan format turnamen
function getRoundLabel(round, format) {
  const totalRounds = format === '16_teams' ? 4 : 3;
  if (round === totalRounds) return 'Grand Final';
  if (round === totalRounds - 1) return 'Semifinal';
  if (round === totalRounds - 2) return 'Quarterfinal';
  return `Round ${round}`;
}

export default function PlayerProfilePage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [profile, setProfile] = useState(null);
  const [rank, setRank] = useState(null);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [history, setHistory] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all' | 'win' | 'loss' | 'upcoming'
  const [errorMsg, setErrorMsg] = useState('');

  // Memuat data profil, peringkat, dan riwayat pertandingan player
  const loadPlayerData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');

    try {
      const session = getSupabaseSession();
      const userId = session?.user?.id;

      if (!userId) {
        setIsLoggedIn(false);
        setProfile(null);
        setHistory([]);
        return;
      }

      setIsLoggedIn(true);

      // 1. Ambil data profil player
      const { data: profData, error: profErr } = await supabaseRequest(
        `profiles?select=*&id=eq.${encodeURIComponent(userId)}`
      );
      if (profErr) throw profErr;
      const myProfile = profData?.[0] || null;
      setProfile(myProfile);

      // 2. Hitung peringkat player di Leaderboard MMR
      const { data: allProfs } = await supabaseRequest(
        'profiles?select=id,mmr&order=mmr.desc'
      );
      if (Array.isArray(allProfs)) {
        setTotalPlayers(allProfs.length);
        const idx = allProfs.findIndex((p) => p.id === userId);
        setRank(idx !== -1 ? idx + 1 : null);
      }

      // 3. Ambil seluruh tim yang pernah diikuti player ini
      const { data: memberships, error: memErr } = await supabaseRequest(
        `team_members?select=team_id&player_id=eq.${encodeURIComponent(userId)}`
      );
      if (memErr) throw memErr;

      const myTeamIds = (memberships || []).map((m) => m.team_id).filter(Boolean);
      if (myTeamIds.length === 0) {
        setHistory([]);
        return;
      }

      const myTeamSet = new Set(myTeamIds);
      const inList = myTeamIds.join(',');

      // 4. Ambil seluruh match yang melibatkan tim-tim milik player
      const { data: matchRows, error: matchErr } = await supabaseRequest(
        `matches?select=*&or=(team_a_id.in.(${inList}),team_b_id.in.(${inList}))&order=created_at.desc`
      );
      if (matchErr) throw matchErr;

      if (!matchRows || matchRows.length === 0) {
        setHistory([]);
        return;
      }

      // 5. Kumpulkan semua ID tim & turnamen terkait untuk pemetaan nama
      const allTeamIds = new Set();
      const allTourneyIds = new Set();
      matchRows.forEach((m) => {
        if (m.team_a_id) allTeamIds.add(m.team_a_id);
        if (m.team_b_id) allTeamIds.add(m.team_b_id);
        if (m.tournament_id) allTourneyIds.add(m.tournament_id);
      });

      const [teamsRes, tourneysRes] = await Promise.all([
        allTeamIds.size > 0
          ? supabaseRequest(`teams?select=id,name&id=in.(${Array.from(allTeamIds).join(',')})`)
          : Promise.resolve({ data: [] }),
        allTourneyIds.size > 0
          ? supabaseRequest(
              `tournaments?select=id,name,mmr_stake,format&id=in.(${Array.from(allTourneyIds).join(',')})`
            )
          : Promise.resolve({ data: [] }),
      ]);

      const teamMap = {};
      (teamsRes.data || []).forEach((t) => {
        teamMap[t.id] = t.name;
      });

      const tourneyMap = {};
      (tourneysRes.data || []).forEach((t) => {
        tourneyMap[t.id] = t;
      });

      // 6. Susun item riwayat match yang siap ditampilkan
      const formattedHistory = matchRows.map((m) => {
        const isTeamA = myTeamSet.has(m.team_a_id);
        const myTeamId = isTeamA ? m.team_a_id : m.team_b_id;
        const oppTeamId = isTeamA ? m.team_b_id : m.team_a_id;
        const tourney = tourneyMap[m.tournament_id] || {};
        const stake = tourney.mmr_stake ?? 25;

        let outcome = 'upcoming';
        if (m.status === 'completed' && m.winner_id) {
          outcome = m.winner_id === myTeamId ? 'win' : 'loss';
        }

        return {
          id: m.id,
          tournamentName: tourney.name || 'Turnamen',
          roundLabel: getRoundLabel(m.round, tourney.format),
          matchNumber: m.match_number,
          myTeamName: teamMap[myTeamId] || 'Tim Kamu',
          opponentTeamName: oppTeamId ? teamMap[oppTeamId] || 'Tim Lawan' : 'Menunggu Lawan (TBD)',
          status: m.status,
          outcome,
          mmrDelta: outcome === 'win' ? stake : outcome === 'loss' ? -stake : 0,
          createdAt: m.created_at,
        };
      });

      setHistory(formattedHistory);
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memuat data profil.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPlayerData(false);
  }, [loadPlayerData]);

  // Hitung statistik ringkasan
  const wins = profile?.wins ?? 0;
  const losses = profile?.losses ?? 0;
  const totalGames = wins + losses;
  const winrate = totalGames > 0 ? Math.round((wins / totalGames) * 100) : 0;

  const filteredHistory = history.filter((item) => {
    if (filter === 'all') return true;
    return item.outcome === filter;
  });

  if (loading) {
    return (
      <div className="py-16 text-center text-gray-400 text-sm">
        Memuat profil &amp; riwayat pertandingan...
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div className="max-w-md mx-auto mt-12 bg-[#141923] border border-[#232b3a] rounded-2xl p-8 text-center shadow-xl space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-600/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
          <LogIn className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-bold text-white">Login Diperlukan</h1>
        <p className="text-sm text-gray-400">
          Masuk menggunakan akun email kamu untuk melihat statistik MMR dan riwayat pertandingan.
        </p>
        <a
          href="/login"
          className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition"
        >
          <LogIn className="w-4 h-4" />
          Pergi ke Halaman Login
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Identitas Player (Tanpa Foto & Nickname Terkunci) */}
      <div className="bg-[#141923] border border-[#232b3a] rounded-2xl p-6 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                {profile?.nickname || 'Player'}
              </h1>
              {profile?.role === 'admin' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold uppercase">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Admin
                </span>
              )}
            </div>

            <div className="text-xs text-gray-400">{profile?.email}</div>

            {/* Info Penguncian Nickname */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0b0e14] border border-[#232b3a] text-[11px] text-gray-400 mt-1">
              <Lock className="w-3 h-3 text-amber-400 shrink-0" />
              <span>Nickname awal terkunci — hanya Admin yang dapat mengubah nama.</span>
            </div>
          </div>

          <button
            onClick={() => loadPlayerData(true)}
            disabled={refreshing}
            className="self-start sm:self-center inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-[#232b3a] text-xs font-semibold text-gray-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Memperbarui...' : 'Refresh Data'}
          </button>
        </div>

        {/* Kartu Statistik Utama */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6 pt-6 border-t border-[#232b3a]">
          <div className="bg-[#0b0e14] border border-[#232b3a] rounded-xl p-4">
            <div className="text-xs text-gray-400 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              MMR Saat Ini
            </div>
            <div className="text-2xl font-black font-mono text-amber-400 mt-1">
              {profile?.mmr ?? 1000}
            </div>
          </div>

          <div className="bg-[#0b0e14] border border-[#232b3a] rounded-xl p-4">
            <div className="text-xs text-gray-400 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-rose-400" />
              Peringkat
            </div>
            <div className="text-2xl font-black text-white mt-1">
              {rank ? `#${rank}` : '—'}
              {totalPlayers > 0 && (
                <span className="text-xs font-normal text-gray-500 ml-1">/ {totalPlayers}</span>
              )}
            </div>
          </div>

          <div className="bg-[#0b0e14] border border-[#232b3a] rounded-xl p-4">
            <div className="text-xs text-gray-400 flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5 text-sky-400" />
              Win / Loss
            </div>
            <div className="text-2xl font-black mt-1">
              <span className="text-emerald-400">{wins}</span>
              <span className="text-gray-600 mx-1">/</span>
              <span className="text-rose-400">{losses}</span>
            </div>
          </div>

          <div className="bg-[#0b0e14] border border-[#232b3a] rounded-xl p-4">
            <div className="text-xs text-gray-400">Winrate</div>
            <div className="text-2xl font-black text-white mt-1">{winrate}%</div>
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all"
                style={{ width: `${winrate}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm">
          {errorMsg}
        </div>
      )}

      {/* Bagian History Match */}
      <div className="bg-[#141923] border border-[#232b3a] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Swords className="w-5 h-5 text-rose-500" />
              History Match
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Riwayat seluruh pertandingan kamu di Gojek Dota Cup.
            </p>
          </div>

          {/* Filter Tab */}
          <div className="flex flex-wrap gap-1.5 bg-[#0b0e14] border border-[#232b3a] rounded-xl p-1 text-xs">
            {[
              { key: 'all', label: `Semua (${history.length})` },
              { key: 'win', label: `Menang (${history.filter((h) => h.outcome === 'win').length})` },
              { key: 'loss', label: `Kalah (${history.filter((h) => h.outcome === 'loss').length})` },
              {
                key: 'upcoming',
                label: `Jadwal (${history.filter((h) => h.outcome === 'upcoming').length})`,
              },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                  filter === tab.key
                    ? 'bg-rose-600 text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Daftar Match */}
        {filteredHistory.length === 0 ? (
          <div className="py-12 text-center bg-[#0b0e14]/60 border border-dashed border-[#232b3a] rounded-xl text-gray-400 text-sm">
            {history.length === 0
              ? 'Belum ada riwayat pertandingan. Daftar turnamen untuk mulai bermain!'
              : 'Tidak ada pertandingan pada filter ini.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredHistory.map((m) => {
              const isWin = m.outcome === 'win';
              const isLoss = m.outcome === 'loss';

              return (
                <div
                  key={m.id}
                  className={`rounded-xl p-4 border transition flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                    isWin
                      ? 'bg-emerald-500/[0.06] border-emerald-500/25'
                      : isLoss
                      ? 'bg-rose-500/[0.06] border-rose-500/25'
                      : 'bg-[#0b0e14] border-[#232b3a]'
                  }`}
                >
                  {/* Kiri: Info Turnamen & Tim */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
                      <span className="font-semibold text-amber-400">{m.tournamentName}</span>
                      <span>•</span>
                      <span>
                        {m.roundLabel} (Match #{m.matchNumber})
                      </span>
                      {m.createdAt && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {new Date(m.createdAt).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-sm sm:text-base font-bold">
                      <span className="text-white">{m.myTeamName}</span>
                      <span className="text-xs font-normal text-gray-500 uppercase px-1.5 py-0.5 rounded bg-[#141923] border border-[#232b3a]">
                        vs
                      </span>
                      <span className="text-gray-300">{m.opponentTeamName}</span>
                    </div>
                  </div>

                  {/* Kanan: Badge Hasil & Perubahan MMR */}
                  <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
                    {isWin ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-mono font-bold text-sm">
                          <TrendingUp className="w-4 h-4" />+{m.mmrDelta} MMR
                        </span>
                        <span className="px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
                          WIN
                        </span>
                      </>
                    ) : isLoss ? (
                      <>
                        <span className="inline-flex items-center gap-1 text-rose-400 font-mono font-bold text-sm">
                          <TrendingDown className="w-4 h-4" />
                          {m.mmrDelta} MMR
                        </span>
                        <span className="px-3 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-extrabold uppercase tracking-wider">
                          LOSS
                        </span>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold uppercase">
                        <Clock className="w-3.5 h-3.5" />
                        Scheduled
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
