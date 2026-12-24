'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Trophy,
  Shuffle,
  AlertCircle,
  CheckCircle2,
  Info,
  X,
  Swords,
} from 'lucide-react';

// Konfigurasi Supabase (tanpa perlu import @supabase/supabase-js agar lolos Preview & Vercel)
const supabaseUrl =
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_URL) ||
  'https://zhahwminquhywhdbzopi.supabase.co';
const supabaseAnonKey =
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
  'sb_publishable_0kvwkE_6O5y7dWlQHu9SAQ_C4ICiQJw';

// Helper membaca sesi login Supabase dari localStorage (otomatis sinkron dengan halaman /login)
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
async function supabaseRequest(path, { method = 'GET', body } = {}) {
  const session = getSupabaseSession();
  const headers = {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${session?.access_token || supabaseAnonKey}`,
    'Content-Type': 'application/json',
  };
  if (method !== 'GET') {
    headers.Prefer = 'return=representation';
  }

  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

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

export default function BracketPage() {
  const [tournaments, setTournaments] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [matches, setMatches] = useState([]);
  const [teams, setTeams] = useState({});
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [randomizing, setRandomizing] = useState(false);
  const [processingMatch, setProcessingMatch] = useState(false);

  // Modal konfirmasi & toast (pengganti alert/confirm bawaan browser)
  const [winnerModal, setWinnerModal] = useState(null); // { match, winnerId, teamName }
  const [showRandomizeModal, setShowRandomizeModal] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Cek status admin dan ambil daftar turnamen
  useEffect(() => {
    const init = async () => {
      try {
        const session = getSupabaseSession();
        if (session?.user?.id) {
          const { data: profList } = await supabaseRequest(
            `profiles?select=role&id=eq.${encodeURIComponent(session.user.id)}`
          );
          setIsAdmin(profList?.[0]?.role === 'admin');
        }

        const { data: tList } = await supabaseRequest(
          'tournaments?select=*&order=created_at.desc'
        );

        setTournaments(tList || []);
        if (tList && tList.length > 0) {
          setSelectedId(tList[0].id);
        }
      } catch (err) {
        console.error('Gagal memuat data awal bagan:', err);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  // Ambil data tim dan seluruh match untuk turnamen terpilih
  const loadBracket = useCallback(async (tid) => {
    if (!tid) return;
    try {
      const { data: tData } = await supabaseRequest(
        `teams?select=*,team_members(profiles(nickname,mmr))&tournament_id=eq.${encodeURIComponent(tid)}`
      );

      const tMap = {};
      (tData || []).forEach((t) => {
        tMap[t.id] = t;
      });
      setTeams(tMap);

      const { data: mData } = await supabaseRequest(
        `matches?select=*&tournament_id=eq.${encodeURIComponent(tid)}&order=round.asc,match_number.asc`
      );

      setMatches(mData || []);
    } catch (err) {
      console.error('Gagal memuat bagan:', err);
    }
  }, []);

  useEffect(() => {
    loadBracket(selectedId);
  }, [selectedId, loadBracket]);

  // Cek apakah sudah ada match yang selesai (untuk pengaman randomize)
  const hasCompletedMatch = matches.some((m) => m.status === 'completed');

  // Fungsi mengacak (Fisher-Yates Shuffle) seluruh tim di Round 1
  const handleRandomizeBracket = async () => {
    if (!isAdmin || !selectedId) return;
    if (hasCompletedMatch) {
      showToast(
        'Bagan tidak bisa diacak karena sudah ada pertandingan yang selesai (MMR sudah diproses).',
        'error'
      );
      setShowRandomizeModal(false);
      return;
    }

    const round1Matches = matches
      .filter((m) => m.round === 1)
      .sort((a, b) => a.match_number - b.match_number);

    if (round1Matches.length === 0) {
      showToast('Belum ada match Round 1 untuk diacak.', 'error');
      setShowRandomizeModal(false);
      return;
    }

    // Ambil semua ID tim yang ikut di turnamen ini lalu acak urutannya
    const teamIds = Object.keys(teams);
    if (teamIds.length < 2) {
      showToast('Minimal butuh 2 tim untuk mengacak bagan.', 'error');
      setShowRandomizeModal(false);
      return;
    }

    setRandomizing(true);
    setShowRandomizeModal(false);

    try {
      const shuffled = [...teamIds];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      // Update setiap match di Round 1 dengan pasangan tim hasil acak
      const updates = round1Matches.map((match, idx) =>
        supabaseRequest(`matches?id=eq.${encodeURIComponent(match.id)}`, {
          method: 'PATCH',
          body: {
            team_a_id: shuffled[idx * 2] || null,
            team_b_id: shuffled[idx * 2 + 1] || null,
            winner_id: null,
            status: 'scheduled',
          },
        })
      );

      // Pastikan ronde 2 ke atas tetap kosong (TBD)
      const laterMatches = matches.filter((m) => m.round > 1);
      laterMatches.forEach((match) => {
        updates.push(
          supabaseRequest(`matches?id=eq.${encodeURIComponent(match.id)}`, {
            method: 'PATCH',
            body: {
              team_a_id: null,
              team_b_id: null,
              winner_id: null,
              status: 'scheduled',
            },
          })
        );
      });

      const results = await Promise.all(updates);
      const firstError = results.find((r) => r.error)?.error;
      if (firstError) throw firstError;

      await loadBracket(selectedId);
      showToast('Bagan Round 1 berhasil diacak!');
    } catch (err) {
      showToast(`Gagal mengacak bagan: ${err.message}`, 'error');
    } finally {
      setRandomizing(false);
    }
  };

  // Buka modal konfirmasi penentuan pemenang
  const requestSetWinner = (match, winnerId) => {
    if (!isAdmin || !winnerId) return;
    if (match.status === 'completed') {
      showToast('Match ini sudah selesai dan MMR sudah diproses.', 'info');
      return;
    }
    setWinnerModal({
      match,
      winnerId,
      teamName: teams[winnerId]?.name || 'Tim',
    });
  };

  // Konfirmasi pemenang match & majukan ke ronde berikutnya
  const confirmSetWinner = async () => {
    if (!winnerModal) return;
    const { match, winnerId } = winnerModal;
    setProcessingMatch(true);

    try {
      // 1. Update match saat ini (memicu trigger process_match_mmr di Supabase)
      const { error } = await supabaseRequest(
        `matches?id=eq.${encodeURIComponent(match.id)}`,
        {
          method: 'PATCH',
          body: { winner_id: winnerId, status: 'completed' },
        }
      );

      if (error) throw error;

      // 2. Majukan pemenang ke ronde berikutnya jika ada
      const nextRound = match.round + 1;
      const nextMatchNumber = Math.ceil(match.match_number / 2);
      const isTeamASlot = match.match_number % 2 === 1;

      const nextMatch = matches.find(
        (m) => m.round === nextRound && m.match_number === nextMatchNumber
      );

      if (nextMatch) {
        const { error: nextErr } = await supabaseRequest(
          `matches?id=eq.${encodeURIComponent(nextMatch.id)}`,
          {
            method: 'PATCH',
            body: isTeamASlot ? { team_a_id: winnerId } : { team_b_id: winnerId },
          }
        );
        if (nextErr) throw nextErr;
      }

      setWinnerModal(null);
      await loadBracket(selectedId);
      showToast(`${teams[winnerId]?.name} menang! MMR player otomatis ter-update.`);
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    } finally {
      setProcessingMatch(false);
    }
  };

  // Kelompokkan match berdasarkan ronde
  const rounds = {};
  matches.forEach((m) => {
    if (!rounds[m.round]) rounds[m.round] = [];
    rounds[m.round].push(m);
  });
  const roundNumbers = Object.keys(rounds)
    .map(Number)
    .sort((a, b) => a - b);

  const getRoundName = (r, totalRounds) => {
    if (r === totalRounds) return 'Grand Final';
    if (r === totalRounds - 1) return 'Semifinal';
    if (r === totalRounds - 2) return 'Quarterfinal';
    return `Round ${r}`;
  };

  return (
    <div className="space-y-6">
      {/* Header & Kontrol */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Swords className="w-6 h-6 text-rose-500" />
            <span>Bagan Turnamen</span>
          </h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {isAdmin
              ? 'Mode Admin: Acak posisi bagan sebelum mulai, atau klik nama tim untuk menetapkan pemenang (Auto-MMR).'
              : 'Pantau hasil pertandingan dan perjalanan tim menuju juara.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Tombol Acak Bagan (Khusus Admin) */}
          {isAdmin && roundNumbers.length > 0 && (
            <button
              onClick={() => {
                if (hasCompletedMatch) {
                  showToast(
                    'Tidak bisa mengacak bagan karena sudah ada match yang selesai.',
                    'error'
                  );
                } else {
                  setShowRandomizeModal(true);
                }
              }}
              disabled={randomizing}
              className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 border transition ${
                hasCompletedMatch
                  ? 'bg-slate-800/60 border-slate-700 text-slate-500 cursor-not-allowed'
                  : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300 shadow-sm'
              }`}
              title={
                hasCompletedMatch
                  ? 'Bagan terkunci karena sudah ada match selesai'
                  : 'Acak posisi seluruh tim di Round 1'
              }
            >
              <Shuffle className={`w-4 h-4 ${randomizing ? 'animate-spin' : ''}`} />
              <span>{randomizing ? 'Mengacak...' : 'Acak Bagan'}</span>
            </button>
          )}

          {/* Pilih Turnamen */}
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="px-4 py-2 rounded-xl bg-[#141923] border border-[#232b3a] text-white text-sm font-medium focus:outline-none focus:border-amber-400"
          >
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Area Bagan */}
      {loading ? (
        <div className="text-gray-400 text-center py-12">Memuat bagan...</div>
      ) : roundNumbers.length === 0 ? (
        <div className="bg-[#141923] border border-[#232b3a] rounded-xl p-10 text-center text-gray-400">
          Bagan belum dibuat untuk turnamen ini. Admin dapat men-generate bagan setelah Spin Wheel di{' '}
          <strong>Admin Panel</strong>.
        </div>
      ) : (
        <div className="flex gap-8 overflow-x-auto pb-6">
          {roundNumbers.map((r) => (
            <div key={r} className="min-w-[260px] flex flex-col justify-around gap-6">
              <div className="text-center text-xs font-bold uppercase tracking-wider text-amber-400 bg-amber-500/10 py-1.5 rounded-lg border border-amber-500/20">
                {getRoundName(r, roundNumbers.length)}
              </div>

              <div className="flex flex-col justify-around flex-1 gap-6">
                {rounds[r].map((m) => {
                  const teamA = m.team_a_id ? teams[m.team_a_id] : null;
                  const teamB = m.team_b_id ? teams[m.team_b_id] : null;
                  return (
                    <div
                      key={m.id}
                      className="bg-[#141923] border border-[#232b3a] rounded-xl overflow-hidden shadow"
                    >
                      <div className="px-3 py-1 bg-[#0b0e14] text-[11px] text-gray-500 flex justify-between">
                        <span>Match #{m.match_number}</span>
                        <span
                          className={
                            m.status === 'completed' ? 'text-emerald-400' : 'text-gray-500'
                          }
                        >
                          {m.status === 'completed' ? 'Selesai' : 'Scheduled'}
                        </span>
                      </div>

                      {/* Team A */}
                      <button
                        disabled={!isAdmin || !teamA || m.status === 'completed'}
                        onClick={() => requestSetWinner(m, m.team_a_id)}
                        className={`w-full px-4 py-3 text-left flex items-center justify-between border-b border-[#232b3a] transition ${
                          m.winner_id && m.winner_id === m.team_a_id
                            ? 'bg-emerald-500/15 text-emerald-300 font-bold'
                            : isAdmin && teamA && m.status !== 'completed'
                            ? 'hover:bg-white/5 text-white cursor-pointer'
                            : 'text-gray-300 cursor-default'
                        }`}
                      >
                        <span className="truncate">{teamA ? teamA.name : 'TBD'}</span>
                        {m.winner_id && m.winner_id === m.team_a_id && (
                          <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                        )}
                      </button>

                      {/* Team B */}
                      <button
                        disabled={!isAdmin || !teamB || m.status === 'completed'}
                        onClick={() => requestSetWinner(m, m.team_b_id)}
                        className={`w-full px-4 py-3 text-left flex items-center justify-between transition ${
                          m.winner_id && m.winner_id === m.team_b_id
                            ? 'bg-emerald-500/15 text-emerald-300 font-bold'
                            : isAdmin && teamB && m.status !== 'completed'
                            ? 'hover:bg-white/5 text-white cursor-pointer'
                            : 'text-gray-300 cursor-default'
                        }`}
                      >
                        <span className="truncate">{teamB ? teamB.name : 'TBD'}</span>
                        {m.winner_id && m.winner_id === m.team_b_id && (
                          <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Daftar Roster Tim */}
      {Object.keys(teams).length > 0 && (
        <div className="pt-6 border-t border-[#232b3a]">
          <h2 className="text-lg font-bold text-white mb-4">Daftar Roster Tim</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Object.values(teams).map((t) => (
              <div
                key={t.id}
                className="bg-[#141923] border border-[#232b3a] rounded-xl p-4"
              >
                <div className="font-bold text-rose-400 mb-2">{t.name}</div>
                <ul className="space-y-1 text-xs text-gray-300">
                  {(t.team_members || []).map((tm, i) => (
                    <li key={i} className="flex justify-between">
                      <span>{tm.profiles?.nickname}</span>
                      <span className="text-amber-400 font-mono">{tm.profiles?.mmr}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI ACAK BAGAN */}
      {showRandomizeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-[#141923] border border-amber-500/40 rounded-2xl p-6 text-center shadow-2xl">
            <div className="w-12 h-12 mx-auto rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center mb-3">
              <Shuffle className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white">Acak Bagan Round 1?</h3>
            <p className="text-xs text-gray-400 mt-1.5">
              Posisi seluruh tim pada pertandingan Round 1 akan diacak ulang tanpa mengubah susunan anggota tim.
            </p>
            <div className="flex gap-3 mt-5">
              <button
                onClick={() => setShowRandomizeModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold transition"
              >
                Batal
              </button>
              <button
                onClick={handleRandomizeBracket}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0e14] text-sm font-extrabold transition"
              >
                Ya, Acak!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI PEMENANG MATCH */}
      {winnerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-[#141923] border border-emerald-500/40 rounded-2xl p-6 text-center shadow-2xl relative">
            <button
              onClick={() => setWinnerModal(null)}
              className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="w-12 h-12 mx-auto rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mb-3">
              <Trophy className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white">Konfirmasi Pemenang</h3>
            <p className="text-xs text-gray-400 mt-1.5">
              Tetapkan <strong className="text-emerald-300">{winnerModal.teamName}</strong> sebagai pemenang? MMR seluruh player pada match ini akan otomatis ter-update.
            </p>
            <div className="flex gap-3 mt-5">
              <button
                disabled={processingMatch}
                onClick={() => setWinnerModal(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold transition"
              >
                Batal
              </button>
              <button
                disabled={processingMatch}
                onClick={confirmSetWinner}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold transition"
              >
                {processingMatch ? 'Memproses...' : 'Ya, Menang'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFIKASI */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 bg-[#141923] border border-amber-500/40 text-white px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold">
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-500" />
          ) : toast.type === 'info' ? (
            <Info className="w-4 h-4 text-sky-400" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-amber-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
