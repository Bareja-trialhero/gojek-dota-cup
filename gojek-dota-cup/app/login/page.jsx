'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';

export default function LoginPage() {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const router = useRouter();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    try {
      if (isRegister) {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { nickname: nickname || email.split('@')[0] },
          },
        });
        if (signUpError) throw signUpError;
        setMessage('Akun berhasil dibuat! Jika diminta verifikasi email, cek inbox kamu. Kalau tidak, langsung Login sekarang.');
        setIsRegister(false);
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
        router.push('/');
        router.refresh();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-12 bg-[#141923] border border-[#232b3a] rounded-2xl p-8 shadow-xl">
      <h1 className="text-2xl font-bold text-white mb-2">
        {isRegister ? 'Daftar Akun Player' : 'Login Player'}
      </h1>
      <p className="text-sm text-gray-400 mb-6">
        {isRegister
          ? 'Daftar sekali pakai email, lalu tinggal klik Join setiap ada turnamen baru.'
          : 'Masuk untuk daftar turnamen dan pantau MMR kamu.'}
      </p>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm">
          {error}
        </div>
      )}
      {message && (
        <div className="mb-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm">
          {message}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {isRegister && (
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Nickname In-Game (Dota 2)</label>
            <input
              type="text"
              required
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="contoh: Miracle-"
              className="w-full px-4 py-2.5 rounded-lg bg-[#0b0e14] border border-[#232b3a] text-white focus:outline-none focus:border-rose-500"
            />
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="player@email.com"
            className="w-full px-4 py-2.5 rounded-lg bg-[#0b0e14] border border-[#232b3a] text-white focus:outline-none focus:border-rose-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimal 6 karakter"
            className="w-full px-4 py-2.5 rounded-lg bg-[#0b0e14] border border-[#232b3a] text-white focus:outline-none focus:border-rose-500"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold transition"
        >
          {loading ? 'Memproses...' : isRegister ? 'Daftar Sekarang' : 'Login'}
        </button>
      </form>

      <div className="mt-6 text-center text-sm text-gray-400">
        {isRegister ? 'Sudah punya akun?' : 'Belum punya akun?'}{' '}
        <button
          onClick={() => {
            setIsRegister(!isRegister);
            setError('');
            setMessage('');
          }}
          className="text-rose-400 hover:underline font-medium"
        >
          {isRegister ? 'Login di sini' : 'Daftar di sini'}
        </button>
      </div>
    </div>
  );
}
