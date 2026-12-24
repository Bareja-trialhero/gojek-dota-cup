'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '../lib/supabase';
import { Calendar, Users, Trophy, CheckCircle2, Swords } from 'lucide-react';

const ROLES = ['Carry (Pos 1)', 'Mid (Pos 2)', 'Offlane (Pos 3)', 'Soft Support (Pos 4)', 'Hard Support (Pos 5)', 'Flex / Any'];

export default function HomePage() {
  const [user, setUser] = useState(null);
  const [tournaments, setTournaments] = useState([]);
  const [registrations, setRegistrations] = useState({});
  const [selectedRole, setSelectedRole] = useState(ROLES[5]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);

  const loadData = async () => {
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    setUser(session?.user ?? null);

    const { data: tourneys } = await supabase
      .from('tournaments')
      .select('*')
      .order('created_at', { ascending: false });

    setTournaments(tourneys || []);

    const { data: regs } = await supabase
      .from('registrations')
      .select('*, profiles(nickname, mmr)');

    const regMap = {};
    (regs || []).forEach((r) => {
      if (!regMap[r.tournament_id]) regMap[r.tournament_id] = [];
      regMap[r.tournament_id].push(r);
    });
    setRegistrations(regMap);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleJoin = async (tournamentId) => {
    if (!user) return alert('Silakan login terlebih dahulu!');
    setActionLoading(tournamentId);
    const { error } = await supabase.from('registrations').insert({
      tournament_id: tournamentId,
      player_id: user.id,
      preferred_role: selectedRole,
    });
    if (error) alert(error.message);
    await loadData();
    setActionLoading(null);
  };

  const handleCancel = async (tournamentId) => {
    if (!user) return;
    setActionLoading(tournamentId);
    const { error } = await supabase
      .from('registrations')
      .delete()
      .eq('tournament_id', tournamentId)
      .eq('player_id', user.id);
    if (error) alert(error.message);
    await loadData();
    setActionLoading(null);
  };

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="bg-gradient-to-r from-[#141923] via-[#1c1421] to-[#141923] border border-[#232b3a] rounded-2xl p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <span className="inline-block px-3 py-1 rounded-full bg-rose-600/20 text-rose-400 text-xs font-semibold mb-3">
            DOTA 2 MIX TEAM COMMUNITY
          </span>
          <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight">
            Gojek Dota Cup
          </h1>
          <p className="text-gray-400 mt-2 max-w-xl">
            Daftar turnamen mix team, acak tim lewat Spin Wheel, bertanding di bagan resmi, dan kumpulkan MMR komunitas.
          </p>
        </div>
        <div className="flex gap-3">
          <Link href="/leaderboard" className="px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-[#232b3a] text-sm font-semibold text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            Leaderboard
          </Link>
          <Link href="/bracket" className="px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-sm font-semibold text-white flex items-center gap-2">
            <Swords className="w-4 h-4" />
            Lihat Bagan
          </Link>
        </div>
      </div>

      {/* Tournament List */}
      <div>
        <h2 className="text-xl font-bold text-white mb-4">Daftar Turnamen</h2>
        {loading ? (
          <div className="text-gray-400 py-12 text-center">Memuat data turnamen...</div>
        ) : tournaments.length === 0 ? (
          <div className="bg-[#141923] border border-[#232b3a] rounded-xl p-10 text-center text-gray-400">
            Belum ada turnamen yang dibuat. Admin bisa membuat turnamen baru di halaman <strong>Admin Panel</strong>.
          </div>
        ) : (
          <div className="grid gap-6">
            {tournaments.map((t) => {
              const tRegs = registrations[t.id] || [];
              const isJoined = user && tRegs.some((r) => r.player_id === user.id);

              return (
                <div key={t.id} className="bg-[#141923] border border-[#232b3a] rounded-xl p-6 space-y-5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-3">
                        <h3 className="text-xl font-bold text-white">{t.name}</h3>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase ${
                          t.status === 'open' ? 'bg-emerald-500/20 text-emerald-400' :
                          t.status === 'ongoing' ? 'bg-amber-500/20 text-amber-400' :
                          'bg-gray-500/20 text-gray-400'
                        }`}>
                          {t.status}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 mt-2 text-sm text-gray-400">
                        <span className="flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-rose-400" />
                          {tRegs.length} Pendaftar ({t.format === '8_teams' ? '8 Tim' : '16 Tim'})
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Trophy className="w-4 h-4 text-amber-400" />
                          ±{t.mmr_stake} MMR / Match
                        </span>
                        {t.start_date && (
                          <span className="flex items-center gap-1.5">
                            <Calendar className="w-4 h-4 text-blue-400" />
                            {new Date(t.start_date).toLocaleDateString('id-ID', { dateStyle: 'medium' })}
                          </span>
                        )}
                      </div>
                    </div>

                    {t.status === 'open' && (
                      <div className="flex flex-wrap items-center gap-3">
                        {!isJoined ? (
                          <>
                            <select
                              value={selectedRole}
                              onChange={(e) => setSelectedRole(e.target.value)}
                              className="px-3 py-2 rounded-lg bg-[#0b0e14] border border-[#232b3a] text-sm text-gray-200"
                            >
                              {ROLES.map((r) => (
                                <option key={r} value={r}>{r}</option>
                              ))}
                            </select>
                            <button
                              onClick={() => handleJoin(t.id)}
                              disabled={actionLoading === t.id}
                              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
                            >
                              {actionLoading === t.id ? 'Mendaftar...' : 'Daftar Turnamen'}
                            </button>
                          </>
                        ) : (
                          <div className="flex items-center gap-3">
                            <span className="flex items-center gap-1.5 text-emerald-400 text-sm font-medium">
                              <CheckCircle2 className="w-4 h-4" /> Sudah Terdaftar
                            </span>
                            <button
                              onClick={() => handleCancel(t.id)}
                              disabled={actionLoading === t.id}
                              className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-400 text-xs font-semibold transition"
                            >
                              Batal
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Registered Players */}
                  {tRegs.length > 0 && (
                    <div className="pt-4 border-t border-[#232b3a]">
                      <div className="text-xs font-semibold text-gray-400 uppercase mb-2">
                        Peserta Terdaftar ({tRegs.length})
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {tRegs.map((r) => (
                          <span
                            key={r.id}
                            className="px-2.5 py-1 rounded-md bg-[#0b0e14] border border-[#232b3a] text-xs text-gray-200"
                          >
                            <strong>{r.profiles?.nickname || 'Player'}</strong>
                            <span className="text-amber-400 ml-1.5 font-mono">{r.profiles?.mmr ?? 1000}</span>
                            {r.preferred_role && <span className="text-gray-500 ml-1.5">• {r.preferred_role.split(' ')[0]}</span>}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
