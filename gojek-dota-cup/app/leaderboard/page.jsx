'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { Trophy } from 'lucide-react';

export default function LeaderboardPage() {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLeaderboard = async () => {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .order('mmr', { ascending: false });
      setPlayers(data || []);
      setLoading(false);
    };
    fetchLeaderboard();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Trophy className="w-7 h-7 text-amber-400" />
        <div>
          <h1 className="text-2xl font-bold text-white">Leaderboard MMR</h1>
          <p className="text-sm text-gray-400">Peringkat player berdasarkan poin MMR dari seluruh turnamen.</p>
        </div>
      </div>

      <div className="bg-[#141923] border border-[#232b3a] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#232b3a] bg-[#0b0e14]/60 text-xs uppercase text-gray-400">
                <th className="py-3.5 px-4">Rank</th>
                <th className="py-3.5 px-4">Player</th>
                <th className="py-3.5 px-4 text-right">MMR</th>
                <th className="py-3.5 px-4 text-right">Win</th>
                <th className="py-3.5 px-4 text-right">Loss</th>
                <th className="py-3.5 px-4 text-right">Winrate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232b3a] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-400">Memuat leaderboard...</td>
                </tr>
              ) : players.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-400">Belum ada player terdaftar.</td>
                </tr>
              ) : (
                players.map((p, idx) => {
                  const total = p.wins + p.losses;
                  const wr = total > 0 ? Math.round((p.wins / total) * 100) : 0;
                  return (
                    <tr key={p.id} className="hover:bg-white/[0.02] transition">
                      <td className="py-3.5 px-4 font-bold">
                        {idx === 0 ? '🥇 #1' : idx === 1 ? '🥈 #2' : idx === 2 ? '🥉 #3' : `#${idx + 1}`}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-white">{p.nickname}</td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-amber-400">{p.mmr}</td>
                      <td className="py-3.5 px-4 text-right text-emerald-400">{p.wins}</td>
                      <td className="py-3.5 px-4 text-right text-rose-400">{p.losses}</td>
                      <td className="py-3.5 px-4 text-right text-gray-300">{wr}%</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
