'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Plus,
  GitBranch,
  Volume2,
  VolumeX,
  Users,
  Edit3,
  Copy,
  RotateCcw,
  Trash2,
  Play,
  Zap,
  Shuffle,
  Search,
  X,
  Crown,
  ArrowRight,
  Layers,
  List,
  Sliders,
  RefreshCw,
  Shield,
  CheckCircle2,
  AlertCircle,
  Info,
} from 'lucide-react';

// Inisialisasi Supabase langsung agar file mandiri (bisa jalan di Preview maupun Vercel)
const supabaseUrl =
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_URL) ||
  'https://zhahwminquhywhdbzopi.supabase.co';
const supabaseAnonKey =
  (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
  'sb_publishable_0kvwkE_6O5y7dWlQHu9SAQ_C4ICiQJw';

const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Palet warna segmen roda per tier
const TIER_WHEEL_PALETTES = {
  1: ['#78350f', '#92400e', '#7c2d12', '#5c2d0c'],
  2: ['#164e63', '#1e3a5f', '#155e75', '#172554'],
  3: ['#14532d', '#1e293b', '#166534', '#1f2937'],
  all: ['#1e293b', '#7f1d1d', '#164e63', '#92400e', '#14532d', '#581c87'],
};

const TIER_BADGE_CLASSES = {
  1: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  2: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  3: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
};

// Membuat 16 slot tim default (P3 = T1, P4 = T2, P5 = T3)
function createDefaultTeams() {
  return Array.from({ length: 16 }, (_, i) => ({
    id: i + 1,
    name: `Tim ${i + 1}`,
    kage: `Kage ${i + 1}`,
    partner: `Partner ${i + 1}`,
    players: [null, null, null],
  }));
}

// Menghitung pembagian Tier 1 / 2 / 3 berdasarkan MMR
function assignTiers(list, config) {
  const cloned = list.map((p) => ({ ...p }));
  if (cloned.length === 0) return cloned;

  if (config.mode === 'custom') {
    const t1Min = Number(config.t1Min) || 0;
    const t2Min = Number(config.t2Min) || 0;
    return cloned.map((p) => {
      let tier = 3;
      if (typeof p.mmr === 'number') {
        if (p.mmr >= t1Min) tier = 1;
        else if (p.mmr >= t2Min) tier = 2;
      }
      return { ...p, tier };
    });
  }

  // Mode Auto-Split: urutkan dari MMR tertinggi -> terendah, bagi rata 3 kelompok
  const indexed = cloned.map((p, idx) => ({ p, idx }));
  indexed.sort((a, b) => (b.p.mmr ?? -1) - (a.p.mmr ?? -1));
  const total = indexed.length;
  const t1Cut = Math.ceil(total / 3);
  const t2Cut = Math.ceil((total * 2) / 3);

  indexed.forEach((item, rank) => {
    if (rank < t1Cut) item.p.tier = 1;
    else if (rank < t2Cut) item.p.tier = 2;
    else item.p.tier = 3;
  });

  return cloned;
}

// Parser teks massal (Nama [Tab/Spasi/Koma] MMR)
function parsePoolText(rawText) {
  const lines = String(rawText || '').split(/\r?\n/);
  const result = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    let name = trimmed;
    let mmr = null;

    if (trimmed.includes('\t')) {
      const parts = trimmed.split('\t').map((s) => s.trim()).filter(Boolean);
      if (parts.length >= 2 && /^\d+$/.test(parts[parts.length - 1].replace(/[.,]/g, ''))) {
        mmr = parseInt(parts.pop().replace(/[.,]/g, ''), 10);
        name = parts.join(' ');
      } else {
        name = parts[0] || trimmed;
      }
    } else if (trimmed.includes(',')) {
      const parts = trimmed.split(',').map((s) => s.trim());
      const lastClean = parts[parts.length - 1].replace(/[.,\s]/g, '');
      if (parts.length >= 2 && /^\d+$/.test(lastClean)) {
        mmr = parseInt(lastClean, 10);
        parts.pop();
        name = parts.join(', ').trim();
      }
    } else {
      const match = trimmed.match(/^(.+?)\s+(\d{1,5})$/);
      if (match) {
        name = match[1].trim();
        mmr = parseInt(match[2], 10);
      }
    }

    if (name) {
      result.push({
        id: null,
        uid: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name,
        mmr,
        tier: 3,
      });
    }
  }
  return result;
}

function TierBadge({ tier, compact = true }) {
  const t = [1, 2, 3].includes(Number(tier)) ? Number(tier) : 3;
  const cls = TIER_BADGE_CLASSES[t] || TIER_BADGE_CLASSES[3];
  const pad = compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs';
  return (
    <span className={`inline-flex items-center font-extrabold rounded border leading-none ${cls} ${pad}`}>
      T{t}
    </span>
  );
}

export default function AdminPage() {
  // Auth & Tournament States
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tournaments, setTournaments] = useState([]);
  const [selectedTid, setSelectedTid] = useState('');

  // Form Buat Turnamen
  const [newName, setNewName] = useState('');
  const [newFormat, setNewFormat] = useState('8_teams');
  const [newMmrStake, setNewMmrStake] = useState(25);

  // Live Draft States
  const [teamCount, setTeamCount] = useState(8);
  const [teams, setTeams] = useState(createDefaultTeams());
  const [pool, setPool] = useState([]);
  const [tierConfig, setTierConfig] = useState({ mode: 'auto', t1Min: 5000, t2Min: 3500 });
  const [wheelTierFilter, setWheelTierFilter] = useState('auto'); // 'auto' | '1' | '2' | '3' | 'all'
  const [draftMode, setDraftMode] = useState('snake'); // 'snake' | 'sequential' | 'manual'
  const [activeTeamIndex, setActiveTeamIndex] = useState(0);
  const [history, setHistory] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // UI & Modal States
  const [rightTab, setRightTab] = useState('teams'); // 'teams' | 'pool'
  const [poolTabFilter, setPoolTabFilter] = useState('all');
  const [poolSearch, setPoolSearch] = useState('');
  const [quickName, setQuickName] = useState('');
  const [quickMmr, setQuickMmr] = useState('');

  const [isSpinning, setIsSpinning] = useState(false);
  const [pendingWinner, setPendingWinner] = useState(null);
  const [manualPickTarget, setManualPickTarget] = useState(null);
  const [manualPickTier, setManualPickTier] = useState('all');
  const [manualPickSearch, setManualPickSearch] = useState('');

  const [showPoolModal, setShowPoolModal] = useState(false);
  const [poolModalText, setPoolModalText] = useState('');
  const [editorTierMode, setEditorTierMode] = useState('auto');
  const [editorT1Min, setEditorT1Min] = useState(5000);
  const [editorT2Min, setEditorT2Min] = useState(3500);

  const [showTeamsModal, setShowTeamsModal] = useState(false);
  const [teamsEditorView, setTeamsEditorView] = useState('form');
  const [teamsDraftEdit, setTeamsDraftEdit] = useState([]);
  const [teamsPasteText, setTeamsPasteText] = useState('');

  const [showResetModal, setShowResetModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  // Refs untuk Canvas, Rotasi, Audio & Toast
  const canvasRef = useRef(null);
  const rotationRef = useRef(0);
  const audioCtxRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Audio Helpers (Web Audio API)
  const getAudioCtx = () => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current?.state === 'suspended') audioCtxRef.current.resume();
    return audioCtxRef.current;
  };

  const playTickSound = () => {
    if (!soundEnabled) return;
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(720, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.035);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.035);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.04);
    } catch (_) {}
  };

  const playWinnerSound = () => {
    if (!soundEnabled) return;
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = ctx.currentTime + i * 0.09;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.15, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.36);
      });
    } catch (_) {}
  };

  // Hitung ulang tier di seluruh pool + slot tim
  const recalcTiers = useCallback((nextPool, nextTeams, cfg) => {
    const all = [...nextPool.map((p) => ({ ref: 'pool', item: p }))];
    nextTeams.forEach((t, ti) => {
      t.players.forEach((p, si) => {
        if (p) all.push({ ref: 'team', ti, si, item: p });
      });
    });

    const tieredItems = assignTiers(all.map((x) => x.item), cfg);
    const updatedPool = [];
    const updatedTeams = nextTeams.map((t) => ({ ...t, players: [...t.players] }));

    all.forEach((meta, idx) => {
      if (meta.ref === 'pool') {
        updatedPool.push(tieredItems[idx]);
      } else {
        updatedTeams[meta.ti].players[meta.si] = tieredItems[idx];
      }
    });

    return { updatedPool, updatedTeams };
  }, []);

  // Ambil daftar turnamen dari Supabase
  const loadTournaments = useCallback(async () => {
    const { data } = await supabase
      .from('tournaments')
      .select('*')
      .order('created_at', { ascending: false });
    setTournaments(data || []);
    if (data && data.length > 0) {
      setSelectedTid((prev) => prev || data[0].id);
    }
  }, []);

  // Cek akses admin saat halaman dibuka
  useEffect(() => {
    const checkAdmin = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          const { data: prof } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', session.user.id)
            .single();
          if (prof?.role === 'admin') {
            setIsAdmin(true);
            await loadTournaments();
          }
        }
      } catch (err) {
        console.error('Error checking admin:', err);
      } finally {
        setLoading(false);
      }
    };
    checkAdmin();
  }, [loadTournaments]);

  // Tarik daftar peserta turnamen dari Supabase ke Pool
  const loadRegistrations = useCallback(async (tid, tList = tournaments) => {
    if (!tid) return;
    const tourney = tList.find((x) => x.id === tid);
    const count = tourney?.format === '16_teams' ? 16 : 8;
    setTeamCount(count);
    const freshTeams = createDefaultTeams();
    setActiveTeamIndex(0);
    setHistory([]);

    const { data: regs } = await supabase
      .from('registrations')
      .select('player_id, preferred_role, profiles(nickname, mmr)')
      .eq('tournament_id', tid);

    const rawPool = (regs || []).map((r) => ({
      id: r.player_id,
      uid: r.player_id,
      name: r.profiles?.nickname || 'Player',
      mmr: typeof r.profiles?.mmr === 'number' ? r.profiles.mmr : 1000,
      role: r.preferred_role,
      tier: 3,
    }));

    const { updatedPool, updatedTeams } = recalcTiers(rawPool, freshTeams, tierConfig);
    setPool(updatedPool);
    setTeams(updatedTeams);
  }, [tournaments, tierConfig, recalcTiers]);

  useEffect(() => {
    if (selectedTid && tournaments.length > 0) {
      loadRegistrations(selectedTid, tournaments);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTid]);

  const activeTeams = teams.slice(0, teamCount);

  // Menentukan slot target berikutnya (Snake / Urut / Manual)
  const getNextDraftTarget = useCallback((customTeams = teams, customMode = draftMode, customActiveIdx = activeTeamIndex, customCount = teamCount) => {
    const slice = customTeams.slice(0, customCount);
    if (customMode === 'manual') {
      const active = slice[customActiveIdx];
      if (active) {
        const emptySlot = active.players.findIndex((p) => !p);
        if (emptySlot !== -1) return { teamIndex: customActiveIdx, slotIndex: emptySlot };
      }
      for (let s = 0; s < 3; s++) {
        for (let t = 0; t < slice.length; t++) {
          if (!slice[t].players[s]) return { teamIndex: t, slotIndex: s };
        }
      }
      return null;
    }

    for (let round = 0; round < 3; round++) {
      const reverse = customMode === 'snake' && round % 2 === 1;
      for (let step = 0; step < slice.length; step++) {
        const tIdx = reverse ? slice.length - 1 - step : step;
        if (!slice[tIdx].players[round]) {
          return { teamIndex: tIdx, slotIndex: round };
        }
      }
    }
    return null;
  }, [teams, draftMode, activeTeamIndex, teamCount]);

  const currentTarget = getNextDraftTarget();

  // Filter pemain yang tampil di roda sesuai Tier
  const getWheelEntries = useCallback(() => {
    let desiredTier = wheelTierFilter;
    if (desiredTier === 'auto') {
      desiredTier = currentTarget ? String(currentTarget.slotIndex + 1) : 'all';
    }

    if (desiredTier === 'all') {
      return {
        entries: pool.map((player, poolIndex) => ({ poolIndex, player })),
        effectiveTier: 'all',
        isFallback: false,
      };
    }

    const tierNum = Number(desiredTier);
    const matched = pool
      .map((player, poolIndex) => ({ poolIndex, player }))
      .filter((item) => item.player.tier === tierNum);

    if (matched.length === 0 && wheelTierFilter === 'auto' && pool.length > 0) {
      return {
        entries: pool.map((player, poolIndex) => ({ poolIndex, player })),
        effectiveTier: 'all',
        isFallback: true,
      };
    }

    return { entries: matched, effectiveTier: tierNum, isFallback: false };
  }, [pool, wheelTierFilter, currentTarget]);

  const wheelData = getWheelEntries();

  // Gambar Spin Wheel di Canvas
  const drawWheel = useCallback((rot = rotationRef.current) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const size = 440;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 10;

    ctx.clearRect(0, 0, size, size);

    const { entries, effectiveTier } = getWheelEntries();
    const count = entries.length;

    if (count === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#151a24';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#2a3447';
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Pool Kosong', cx, cy - 42);
      return;
    }

    const palette = TIER_WHEEL_PALETTES[effectiveTier] || TIER_WHEEL_PALETTES.all;
    const arc = (Math.PI * 2) / count;

    for (let i = 0; i < count; i++) {
      const startAngle = rot + i * arc;
      const endAngle = startAngle + arc;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = palette[i % palette.length];
      ctx.fill();

      ctx.lineWidth = count > 60 ? 0.6 : 1.2;
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(startAngle + arc / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f8fafc';

      let fontSize = 13;
      if (count > 80) fontSize = 8;
      else if (count > 50) fontSize = 9.5;
      else if (count > 30) fontSize = 11;
      else if (count <= 12) fontSize = 14;

      ctx.font = `700 ${fontSize}px sans-serif`;
      const maxChars = count > 60 ? 12 : 16;
      const rawName = entries[i].player.name;
      const label = rawName.length > maxChars ? rawName.slice(0, maxChars - 1) + '…' : rawName;
      ctx.fillText(label, radius - 14, 0);
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#d4af37';
    ctx.stroke();
  }, [getWheelEntries]);

  useEffect(() => {
    drawWheel(rotationRef.current);
  }, [drawWheel, pool, wheelTierFilter, teams, activeTeamIndex, draftMode, teamCount]);

  // Spin 1 Pemain
  const startSpin = useCallback(() => {
    if (isSpinning) return;
    const target = getNextDraftTarget();
    if (!target) {
      showToast('Semua tim sudah lengkap!', 'info');
      return;
    }

    const { entries } = getWheelEntries();
    if (entries.length === 0) {
      showToast('Tidak ada pemain tersedia pada tier roda ini.', 'error');
      return;
    }

    setIsSpinning(true);
    const count = entries.length;
    const arc = (Math.PI * 2) / count;
    const winnerIdx = Math.floor(Math.random() * count);

    const jitter = (Math.random() * 0.65 + 0.175) * arc;
    const targetAngleMod = ((Math.PI * 2) - ((winnerIdx * arc + jitter) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const currentMod = ((rotationRef.current % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    let delta = targetAngleMod - currentMod;
    if (delta < 0) delta += Math.PI * 2;

    const extraSpins = (5 + Math.floor(Math.random() * 3)) * Math.PI * 2;
    const startRot = rotationRef.current;
    const finalRot = startRot + extraSpins + delta;
    const duration = 3800;
    const startTime = performance.now();
    let lastSeg = -1;

    const animate = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      const curRot = startRot + (finalRot - startRot) * eased;
      rotationRef.current = curRot;

      const normAngle = (((-curRot) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const curSeg = Math.floor(normAngle / arc);
      if (curSeg !== lastSeg) {
        lastSeg = curSeg;
        playTickSound();
      }

      drawWheel(curRot);

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        setIsSpinning(false);
        playWinnerSound();
        setPendingWinner({
          poolIndex: entries[winnerIdx].poolIndex,
          player: entries[winnerIdx].player,
          teamIndex: target.teamIndex,
          slotIndex: target.slotIndex,
        });
      }
    };

    requestAnimationFrame(animate);
  }, [isSpinning, getNextDraftTarget, getWheelEntries, drawWheel, showToast]);

  // Shortcut Keyboard: Space untuk Spin, Escape untuk tutup modal
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName || '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      const anyModal = Boolean(pendingWinner || manualPickTarget || showPoolModal || showTeamsModal || showResetModal);
      if (e.code === 'Space' && !anyModal) {
        e.preventDefault();
        startSpin();
      } else if (e.code === 'Escape') {
        setPendingWinner(null);
        setManualPickTarget(null);
        setShowPoolModal(false);
        setShowTeamsModal(false);
        setShowResetModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startSpin, pendingWinner, manualPickTarget, showPoolModal, showTeamsModal, showResetModal]);

  const confirmWinner = () => {
    if (!pendingWinner) return;
    const { poolIndex, teamIndex, slotIndex } = pendingWinner;
    const nextPool = [...pool];
    const [picked] = nextPool.splice(poolIndex, 1);
    const nextTeams = teams.map((t, i) =>
      i === teamIndex ? { ...t, players: t.players.map((p, s) => (s === slotIndex ? picked : p)) } : t
    );

    if (picked) {
      setPool(nextPool);
      setTeams(nextTeams);
      setHistory((prev) => [...prev, { type: 'single', teamIndex, slotIndex, player: picked, prevPlayer: null }]);
      if (draftMode !== 'manual') {
        const nextT = getNextDraftTarget(nextTeams, draftMode, activeTeamIndex, teamCount);
        if (nextT) setActiveTeamIndex(nextT.teamIndex);
      }
    }
    setPendingWinner(null);
  };

  // Spin Semua (Auto-fill sesuai Tier)
  const startSpinAll = () => {
    if (isSpinning) return;
    if (!currentTarget) {
      showToast('Semua tim sudah lengkap!', 'info');
      return;
    }
    if (pool.length === 0) {
      showToast('Pool pemain kosong!', 'error');
      return;
    }

    setIsSpinning(true);
    const startRot = rotationRef.current;
    const totalRot = 6 * Math.PI * 2 + Math.random() * Math.PI * 2;
    const duration = 2200;
    const startTime = performance.now();
    let lastTick = 0;

    const animate = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const curRot = startRot + totalRot * eased;
      rotationRef.current = curRot;

      if (now - lastTick > 75 && progress < 0.92) {
        lastTick = now;
        playTickSound();
      }
      drawWheel(curRot);

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        setIsSpinning(false);
        const nextPool = [...pool];
        const nextTeams = teams.map((t) => ({ ...t, players: [...t.players] }));
        const batchPicks = [];

        for (let slotIndex = 0; slotIndex < 3; slotIndex++) {
          const targetTier = slotIndex + 1;
          const teamIndices = [];
          for (let t = 0; t < teamCount; t++) {
            if (!nextTeams[t].players[slotIndex]) teamIndices.push(t);
          }
          for (let i = teamIndices.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [teamIndices[i], teamIndices[j]] = [teamIndices[j], teamIndices[i]];
          }

          for (const teamIndex of teamIndices) {
            if (nextPool.length === 0) break;
            let candidates = nextPool
              .map((p, idx) => ({ p, idx }))
              .filter((x) => x.p.tier === targetTier)
              .map((x) => x.idx);
            if (candidates.length === 0) candidates = nextPool.map((_, idx) => idx);

            const chosenIdx = candidates[Math.floor(Math.random() * candidates.length)];
            const [picked] = nextPool.splice(chosenIdx, 1);
            nextTeams[teamIndex].players[slotIndex] = picked;
            batchPicks.push({ teamIndex, slotIndex, player: picked });
          }
        }

        if (batchPicks.length > 0) {
          playWinnerSound();
          setPool(nextPool);
          setTeams(nextTeams);
          setHistory((prev) => [...prev, { type: 'batch', picks: batchPicks }]);
          showToast(`${batchPicks.length} slot terisi otomatis sesuai Tier 1/2/3!`);
        }
      }
    };

    requestAnimationFrame(animate);
  };

  const shufflePool = () => {
    if (isSpinning || pool.length < 2) return;
    const next = [...pool];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    setPool(next);
    showToast('Urutan roda diacak!', 'info');
  };

  const undoLastPick = () => {
    if (isSpinning || history.length === 0) return;
    const nextHistory = [...history];
    const last = nextHistory.pop();
    const nextPool = [...pool];
    const nextTeams = teams.map((t) => ({ ...t, players: [...t.players] }));

    if (last.type === 'batch') {
      for (let i = last.picks.length - 1; i >= 0; i--) {
        const item = last.picks[i];
        const cur = nextTeams[item.teamIndex].players[item.slotIndex];
        if (cur) {
          nextPool.push(cur);
          nextTeams[item.teamIndex].players[item.slotIndex] = null;
        }
      }
      showToast(`Undo Spin Semua (${last.picks.length} pemain kembali ke pool).`, 'info');
    } else {
      const cur = nextTeams[last.teamIndex].players[last.slotIndex];
      if (cur) nextPool.push(cur);
      nextTeams[last.teamIndex].players[last.slotIndex] = last.prevPlayer || null;
      if (last.prevPlayer) {
        const idx = nextPool.findIndex((p) => p.uid === last.prevPlayer.uid);
        if (idx !== -1) nextPool.splice(idx, 1);
      }
      showToast('Pick terakhir dibatalkan.', 'info');
    }

    const { updatedPool, updatedTeams } = recalcTiers(nextPool, nextTeams, tierConfig);
    setPool(updatedPool);
    setTeams(updatedTeams);
    setHistory(nextHistory);
  };

  const handleSetTeamCount = (count) => {
    if (isSpinning || teamCount === count) return;
    if (count === 8) {
      const returned = [];
      const nextTeams = teams.map((t, i) => {
        if (i >= 8) {
          t.players.forEach((p) => {
            if (p) returned.push(p);
          });
          return { ...t, players: [null, null, null] };
        }
        return t;
      });
      if (returned.length > 0) {
        const { updatedPool, updatedTeams } = recalcTiers([...pool, ...returned], nextTeams, tierConfig);
        setPool(updatedPool);
        setTeams(updatedTeams);
        showToast(`${returned.length} pemain dari Tim 9–16 dikembalikan ke pool.`, 'info');
      }
    }
    setTeamCount(count);
    if (activeTeamIndex >= count) setActiveTeamIndex(0);
  };

  // Buat Turnamen Baru
  const createTournament = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from('tournaments').insert({
      name: newName,
      format: newFormat,
      mmr_stake: Number(newMmrStake),
      status: 'open',
    });
    if (error) {
      showToast(error.message, 'error');
      return;
    }
    setNewName('');
    await loadTournaments();
    showToast('Turnamen baru berhasil dibuat!');
  };

  // Simpan Tim & Generate Bagan ke Supabase
  const saveTeamsAndGenerateBracket = async () => {
    if (!selectedTid) {
      showToast('Pilih turnamen terlebih dahulu.', 'error');
      return;
    }
    const nonEmptyTeams = activeTeams.filter((t) => t.players.some(Boolean));
    if (nonEmptyTeams.length < 2) {
      showToast('Minimal butuh 2 tim terisi untuk membuat bagan!', 'error');
      return;
    }

    setSaving(true);
    try {
      await supabase.from('matches').delete().eq('tournament_id', selectedTid);
      await supabase.from('teams').delete().eq('tournament_id', selectedTid);

      const createdTeamIds = [];
      let skippedManual = 0;

      for (const t of nonEmptyTeams) {
        const { data: teamRow, error: tErr } = await supabase
          .from('teams')
          .insert({ tournament_id: selectedTid, name: t.name })
          .select()
          .single();
        if (tErr) throw tErr;
        createdTeamIds.push(teamRow.id);

        const drafted = t.players.filter(Boolean);
        const dbMembers = drafted
          .filter((m) => m.id)
          .map((m) => ({
            team_id: teamRow.id,
            player_id: m.id,
          }));
        skippedManual += drafted.length - dbMembers.length;

        if (dbMembers.length > 0) {
          const { error: mErr } = await supabase.from('team_members').insert(dbMembers);
          if (mErr) throw mErr;
        }
      }

      const totalSlotsBracket = createdTeamIds.length <= 4 ? 4 : createdTeamIds.length <= 8 ? 8 : 16;
      const totalRounds = Math.log2(totalSlotsBracket);
      const matchRows = [];

      for (let i = 0; i < totalSlotsBracket / 2; i++) {
        matchRows.push({
          tournament_id: selectedTid,
          round: 1,
          match_number: i + 1,
          team_a_id: createdTeamIds[i * 2] || null,
          team_b_id: createdTeamIds[i * 2 + 1] || null,
          status: 'scheduled',
        });
      }

      for (let r = 2; r <= totalRounds; r++) {
        const count = totalSlotsBracket / Math.pow(2, r);
        for (let m = 1; m <= count; m++) {
          matchRows.push({
            tournament_id: selectedTid,
            round: r,
            match_number: m,
            team_a_id: null,
            team_b_id: null,
            status: 'scheduled',
          });
        }
      }

      const { error: matchErr } = await supabase.from('matches').insert(matchRows);
      if (matchErr) throw matchErr;

      await supabase.from('tournaments').update({ status: 'ongoing' }).eq('id', selectedTid);
      showToast(
        skippedManual > 0
          ? `Bagan dibuat! (${skippedManual} pemain input manual tanpa akun tidak di-link ke MMR)`
          : 'Tim disimpan & Bagan Turnamen berhasil dibuat! Cek menu Bagan.'
      );
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  // Copy Roster TSV untuk Excel/Sheets
  const copyAllRoster = async () => {
    const header = ['Nama Tim', 'Kage', 'Partner', 'Pemain 3 (T1)', 'Pemain 4 (T2)', 'Pemain 5 (T3)', 'Avg MMR'].join('\t');
    const rows = activeTeams.map((t) => {
      const mmrs = t.players.filter((p) => p && typeof p.mmr === 'number').map((p) => p.mmr);
      const avg = mmrs.length ? Math.round(mmrs.reduce((a, b) => a + b, 0) / mmrs.length) : '';
      return [
        t.name,
        t.kage,
        t.partner,
        t.players[0]?.name || '',
        t.players[1]?.name || '',
        t.players[2]?.name || '',
        avg,
      ].join('\t');
    });
    try {
      await navigator.clipboard.writeText([header, ...rows].join('\n'));
      showToast(`Roster ${teamCount} tim disalin! Siap paste ke Excel/Sheets.`);
    } catch {
      showToast('Gagal menyalin ke clipboard.', 'error');
    }
  };

  // Tambah Pemain Satuan
  const quickAddPlayer = () => {
    if (isSpinning || !quickName.trim()) return;
    const newPlayer = {
      id: null,
      uid: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: quickName.trim(),
      mmr: quickMmr.trim() === '' ? null : parseInt(quickMmr, 10) || 0,
      tier: 3,
    };
    const { updatedPool, updatedTeams } = recalcTiers([...pool, newPlayer], teams, tierConfig);
    setPool(updatedPool);
    setTeams(updatedTeams);
    setQuickName('');
    setQuickMmr('');
    showToast(`"${newPlayer.name}" ditambahkan ke pool.`);
  };

  const clearSlotDirectly = (teamIndex, slotIndex, e) => {
    if (e) e.stopPropagation();
    if (isSpinning) return;
    const cur = teams[teamIndex].players[slotIndex];
    if (!cur) return;
    const nextTeams = teams.map((t, i) =>
      i === teamIndex ? { ...t, players: t.players.map((p, s) => (s === slotIndex ? null : p)) } : t
    );
    const { updatedPool, updatedTeams } = recalcTiers([...pool, cur], nextTeams, tierConfig);
    setPool(updatedPool);
    setTeams(updatedTeams);
    showToast(`${cur.name} dikembalikan ke pool.`, 'info');
  };

  const selectManualPlayer = (poolIdx) => {
    if (!manualPickTarget || !pool[poolIdx]) return;
    const { teamIndex, slotIndex } = manualPickTarget;
    const nextPool = [...pool];
    const [picked] = nextPool.splice(poolIdx, 1);
    const prevPlayer = teams[teamIndex].players[slotIndex];
    if (prevPlayer) nextPool.push(prevPlayer);

    const nextTeams = teams.map((t, i) =>
      i === teamIndex ? { ...t, players: t.players.map((p, s) => (s === slotIndex ? picked : p)) } : t
    );
    setPool(nextPool);
    setTeams(nextTeams);
    setHistory((prev) => [...prev, { type: 'single', teamIndex, slotIndex, player: picked, prevPlayer }]);
    setManualPickTarget(null);
    showToast(`${picked.name} masuk ke ${teams[teamIndex].name} (P${slotIndex + 3}).`);
  };

  // Modal Input Pool & Tier
  const openPoolModal = () => {
    setEditorTierMode(tierConfig.mode);
    setEditorT1Min(tierConfig.t1Min);
    setEditorT2Min(tierConfig.t2Min);
    setPoolModalText(
      pool.map((p) => (typeof p.mmr === 'number' ? `${p.name}\t${p.mmr}` : p.name)).join('\n')
    );
    setShowPoolModal(true);
  };

  const savePoolModal = () => {
    const parsed = parsePoolText(poolModalText);
    const existingByName = new Map(pool.map((p) => [p.name.toLowerCase(), p]));
    const merged = parsed.map((p) => {
      const found = existingByName.get(p.name.toLowerCase());
      return found ? { ...p, id: found.id, uid: found.uid } : p;
    });
    const nextCfg = { mode: editorTierMode, t1Min: Number(editorT1Min) || 0, t2Min: Number(editorT2Min) || 0 };
    const { updatedPool, updatedTeams } = recalcTiers(merged, teams, nextCfg);
    setTierConfig(nextCfg);
    setPool(updatedPool);
    setTeams(updatedTeams);
    setShowPoolModal(false);
    showToast(`Pool diperbarui (${updatedPool.length} pemain) & Tier dikalkulasi!`);
  };

  // Modal Edit Tim
  const openTeamsModal = () => {
    const slice = teams.slice(0, teamCount).map((t) => ({ name: t.name, kage: t.kage, partner: t.partner }));
    setTeamsDraftEdit(slice);
    setTeamsPasteText(slice.map((t) => `${t.name}\t${t.kage}\t${t.partner}`).join('\n'));
    setTeamsEditorView('form');
    setShowTeamsModal(true);
  };

  const saveTeamsModal = () => {
    let finalSlice = teamsDraftEdit;
    if (teamsEditorView === 'paste') {
      const lines = teamsPasteText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      finalSlice = teamsDraftEdit.map((item, i) => {
        if (!lines[i]) return item;
        const parts = lines[i].includes('\t')
          ? lines[i].split('\t').map((s) => s.trim())
          : lines[i].split(',').map((s) => s.trim());
        return {
          name: parts[0] || item.name,
          kage: parts[1] || item.kage,
          partner: parts[2] || item.partner,
        };
      });
    }
    setTeams((prev) =>
      prev.map((t, i) => (i < teamCount && finalSlice[i] ? { ...t, ...finalSlice[i] } : t))
    );
    setShowTeamsModal(false);
    showToast(`Daftar ${teamCount} tim berhasil disimpan!`);
  };

  const confirmReset = () => {
    const returned = [];
    const clearedTeams = teams.map((t) => {
      t.players.forEach((p) => {
        if (p) returned.push(p);
      });
      return { ...t, players: [null, null, null] };
    });
    const { updatedPool, updatedTeams } = recalcTiers([...pool, ...returned], clearedTeams, tierConfig);
    setPool(updatedPool);
    setTeams(updatedTeams);
    setHistory([]);
    setActiveTeamIndex(0);
    setShowResetModal(false);
    showToast('Draft di-reset! Semua pemain kembali ke pool.');
  };

  // Statistik turunan
  const totalPicked = activeTeams.reduce((sum, t) => sum + t.players.filter(Boolean).length, 0);
  const completeTeamsCount = activeTeams.filter((t) => t.players.filter(Boolean).length === 3).length;
  const totalSlots = teamCount * 3;

  const filteredPool = pool
    .map((player, idx) => ({ player, idx }))
    .filter((item) => {
      if (poolTabFilter !== 'all' && item.player.tier !== Number(poolTabFilter)) return false;
      if (!poolSearch.trim()) return true;
      const q = poolSearch.trim().toLowerCase();
      return item.player.name.toLowerCase().includes(q) || String(item.player.mmr || '').includes(q);
    })
    .sort((a, b) => (b.player.mmr ?? -1) - (a.player.mmr ?? -1));

  if (loading) {
    return <div className="text-center py-12 text-gray-400">Memeriksa akses admin...</div>;
  }

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-[#141923] border border-rose-500/30 rounded-xl p-8 text-center">
        <h1 className="text-xl font-bold text-rose-400 mb-2">Akses Ditolak</h1>
        <p className="text-sm text-gray-400">
          Halaman ini khusus Admin. Ubah kolom <code className="text-amber-400">role</code> akunmu menjadi{' '}
          <code className="text-amber-400">admin</code> di Table Editor Supabase (<code className="text-amber-400">profiles</code>).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* SECTION 1: BUAT TURNAMEN BARU */}
      <div className="bg-[#151a24] border border-slate-800 rounded-2xl p-5">
        <h2 className="text-base font-bold text-white mb-3 flex items-center gap-2">
          <Plus className="w-5 h-5 text-rose-500" /> Buat Turnamen Baru
        </h2>
        <form onSubmit={createTournament} className="grid sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nama Turnamen (cth: Gojek Cup S1)"
            className="sm:col-span-2 px-4 py-2 rounded-xl bg-[#0d1017] border border-slate-700 text-white text-sm focus:outline-none focus:border-amber-400"
          />
          <select
            value={newFormat}
            onChange={(e) => setNewFormat(e.target.value)}
            className="px-4 py-2 rounded-xl bg-[#0d1017] border border-slate-700 text-white text-sm"
          >
            <option value="8_teams">8 Tim</option>
            <option value="16_teams">16 Tim</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              value={newMmrStake}
              onChange={(e) => setNewMmrStake(e.target.value)}
              className="w-24 px-3 py-2 rounded-xl bg-[#0d1017] border border-slate-700 text-white text-sm font-mono"
              title="MMR Stake per Match"
            />
            <button
              type="submit"
              className="flex-1 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold transition"
            >
              Buat
            </button>
          </div>
        </form>
      </div>

      {/* SECTION 2: LIVE DRAFT SPIN WHEEL HEADER */}
      <div className="bg-[#151a24] border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#e03c31] to-[#a8231a] flex items-center justify-center shadow-lg border border-rose-500/40">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="font-black text-lg tracking-wide text-white leading-tight">
              DOTA 2 <span className="text-[#d4af37]">LIVE DRAFT</span>
            </h2>
            <p className="text-xs text-slate-400">{teamCount} Tim • Tier 1 / 2 / 3 Berbasis MMR</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Pilih Turnamen + Refresh Pendaftar */}
          <div className="flex items-center gap-1.5">
            <select
              value={selectedTid}
              onChange={(e) => setSelectedTid(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0d1017] border border-[#d4af37]/50 text-white text-xs font-semibold"
            >
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => loadRegistrations(selectedTid)}
              title="Tarik ulang daftar peserta dari Supabase"
              className="p-2 rounded-xl bg-[#1d2432] hover:bg-slate-700 border border-slate-700 text-amber-400 transition"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {/* 8 / 16 Tim */}
          <div className="flex items-center bg-[#0d1017] border border-slate-700 rounded-xl p-1 text-xs">
            <button
              onClick={() => handleSetTeamCount(8)}
              className={`px-2.5 py-1 rounded-lg font-bold transition ${
                teamCount === 8 ? 'bg-[#d4af37] text-[#0d1017]' : 'text-slate-400 hover:text-white'
              }`}
            >
              8 Tim
            </button>
            <button
              onClick={() => handleSetTeamCount(16)}
              className={`px-2.5 py-1 rounded-lg font-bold transition ${
                teamCount === 16 ? 'bg-[#d4af37] text-[#0d1017]' : 'text-slate-400 hover:text-white'
              }`}
            >
              16 Tim
            </button>
          </div>

          {/* Mode Draft */}
          <div className="flex items-center bg-[#0d1017] border border-slate-700 rounded-xl p-1 text-xs">
            {[
              { key: 'snake', label: 'Snake' },
              { key: 'sequential', label: 'Urut' },
              { key: 'manual', label: 'Manual' },
            ].map((m) => (
              <button
                key={m.key}
                onClick={() => !isSpinning && setDraftMode(m.key)}
                className={`px-2.5 py-1 rounded-lg font-bold transition ${
                  draftMode === m.key ? 'bg-[#d4af37] text-[#0d1017]' : 'text-slate-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setSoundEnabled((s) => !s)}
            className="px-2.5 py-2 rounded-xl bg-[#1d2432] hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-[#d4af37]" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>

          <button
            onClick={openPoolModal}
            className="px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Sliders className="w-3.5 h-3.5 text-[#d4af37]" />
            <span>Pool &amp; MMR</span>
          </button>

          <button
            onClick={openTeamsModal}
            className="px-3 py-2 rounded-xl bg-[#1d2432] hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#d4af37]" />
            <span>Edit Tim</span>
          </button>

          <button
            onClick={copyAllRoster}
            className="px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy</span>
          </button>

          <button
            onClick={undoLastPick}
            disabled={history.length === 0 || isSpinning}
            className="px-2.5 py-2 rounded-xl bg-[#1d2432] hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 text-xs font-semibold"
            title="Undo"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => !isSpinning && setShowResetModal(true)}
            className="px-2.5 py-2 rounded-xl bg-rose-600/15 hover:bg-rose-600/30 border border-rose-500/40 text-rose-400 text-xs font-semibold"
            title="Reset Draft"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={saveTeamsAndGenerateBracket}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-lg"
          >
            <GitBranch className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan & Buat Bagan'}</span>
          </button>
        </div>
      </div>

      {/* SECTION 3: MAIN DRAFT WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: SPIN WHEEL STAGE */}
        <div className="lg:col-span-7 flex flex-col items-center gap-4">
          {/* Active Team Banner */}
          <div className="w-full bg-[#151a24] border border-[#d4af37]/40 rounded-2xl p-4 shadow-xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1.5 h-full bg-gradient-to-b from-[#d4af37] via-[#e03c31] to-[#d4af37]" />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pl-2">
              <div>
                <div className="text-[11px] uppercase tracking-widest text-[#d4af37] font-bold flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#e03c31] animate-pulse" />
                  SEDANG MEMILIH UNTUK:
                </div>
                {currentTarget ? (
                  <>
                    <div className="text-xl sm:text-2xl font-extrabold text-white mt-0.5 flex items-center gap-2 flex-wrap">
                      <span>{teams[currentTarget.teamIndex].name} —</span>
                      <span className="text-[#d4af37]">Pemain {currentTarget.slotIndex + 3}</span>
                      <TierBadge tier={currentTarget.slotIndex + 1} compact={false} />
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Kage: {teams[currentTarget.teamIndex].kage} • Partner: {teams[currentTarget.teamIndex].partner}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-xl font-extrabold text-emerald-400 mt-0.5">
                      DRAFT SELESAI! — {teamCount} Tim Lengkap
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Klik &quot;Simpan &amp; Buat Bagan&quot; untuk mempublikasikan bracket turnamen.
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center gap-4 bg-[#0d1017]/80 border border-slate-800 rounded-xl px-4 py-2 self-start sm:self-center">
                <div className="text-center">
                  <div className="text-[10px] uppercase text-slate-400">Terpilih</div>
                  <div className="text-lg font-extrabold text-[#d4af37] tabular-nums">
                    {totalPicked} / {totalSlots}
                  </div>
                </div>
                <div className="w-px h-7 bg-slate-800" />
                <div className="text-center">
                  <div className="text-[10px] uppercase text-slate-400">Sisa Pool</div>
                  <div className="text-lg font-extrabold text-white tabular-nums">{pool.length}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Wheel Tier Filter */}
          <div className="w-full flex flex-wrap items-center justify-between gap-2 bg-[#151a24] border border-slate-800 rounded-xl px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-400 font-semibold flex items-center gap-1 mr-1">
                <Layers className="w-3.5 h-3.5 text-[#d4af37]" /> Roda:
              </span>
              {[
                { key: 'auto', label: 'Auto (Slot)', active: 'bg-[#d4af37] text-[#0d1017]' },
                { key: '1', label: 'Tier 1', active: 'bg-amber-500 text-[#0d1017]' },
                { key: '2', label: 'Tier 2', active: 'bg-sky-400 text-[#0d1017]' },
                { key: '3', label: 'Tier 3', active: 'bg-emerald-400 text-[#0d1017]' },
                { key: 'all', label: 'Semua', active: 'bg-slate-200 text-[#0d1017]' },
              ].map((btn) => (
                <button
                  key={btn.key}
                  onClick={() => !isSpinning && setWheelTierFilter(btn.key)}
                  className={`px-2.5 py-1 rounded-lg font-bold transition ${
                    wheelTierFilter === btn.key ? btn.active : 'bg-[#0d1017] text-slate-400 hover:text-white'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
            <div className="text-[11px] font-semibold text-slate-400">
              {wheelData.effectiveTier === 'all'
                ? `Semua Pool (${wheelData.entries.length} pemain)`
                : `Tier ${wheelData.effectiveTier} (${wheelData.entries.length} pemain)`}
            </div>
          </div>

          {/* Wheel Canvas */}
          <div className="relative w-full max-w-[440px] aspect-square flex items-center justify-center">
            <canvas
              ref={canvasRef}
              width={440}
              height={440}
              className="w-full h-full rounded-full drop-shadow-[0_0_28px_rgba(0,0,0,0.85)]"
            />
            {/* Right Pointer */}
            <div className="absolute -right-2 top-1/2 -translate-y-1/2 z-20 pointer-events-none">
              <svg width="42" height="36" viewBox="0 0 46 40" fill="none">
                <path d="M2 20L42 4L35 20L42 36L2 20Z" fill="#e03c31" stroke="#f3d36b" strokeWidth="2.5" strokeLinejoin="round" />
                <circle cx="34" cy="20" r="4" fill="#0d1017" stroke="#f3d36b" strokeWidth="2" />
              </svg>
            </div>
            {/* Center Spin Button */}
            <button
              onClick={startSpin}
              disabled={isSpinning || !currentTarget || wheelData.entries.length === 0}
              className="absolute z-10 w-16 h-16 rounded-full bg-[#0d1017] border-4 border-[#d4af37] shadow-[0_0_20px_rgba(212,175,55,0.4)] flex items-center justify-center hover:scale-105 active:scale-95 disabled:opacity-50 transition"
            >
              <span className="font-black text-xs text-[#d4af37] tracking-wider">SPIN</span>
            </button>
          </div>

          {/* Action Buttons */}
          <div className="w-full max-w-[440px] flex flex-col gap-2.5">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                onClick={startSpin}
                disabled={isSpinning || !currentTarget || wheelData.entries.length === 0}
                className="flex-1 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#e03c31] to-[#9b1c14] hover:brightness-110 disabled:opacity-40 text-white font-extrabold text-base tracking-wider uppercase flex items-center justify-center gap-2 shadow-lg shadow-rose-600/30 transition"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>{isSpinning ? 'Memutar...' : 'SPIN!'}</span>
              </button>

              <button
                onClick={startSpinAll}
                disabled={isSpinning || !currentTarget || pool.length === 0}
                className="py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#d4af37] to-amber-500 hover:brightness-110 disabled:opacity-40 text-[#0d1017] font-extrabold text-sm flex items-center justify-center gap-2 transition"
              >
                <Zap className="w-4 h-4 fill-current" />
                <span>Spin Semua</span>
              </button>
            </div>

            <button
              onClick={shufflePool}
              disabled={isSpinning || pool.length < 2}
              className="w-full py-2.5 px-4 rounded-xl bg-[#1d2432] hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-2 transition"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Acak Urutan Roda</span>
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: TEAMS & POOL PANEL */}
        <div className="lg:col-span-5 bg-[#151a24] border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[820px]">
          {/* Tabs */}
          <div className="grid grid-cols-2 border-b border-slate-800 bg-[#0d1017]/60 p-1.5 gap-1.5">
            <button
              onClick={() => setRightTab('teams')}
              className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition ${
                rightTab === 'teams' ? 'bg-[#1d2432] text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4 text-[#d4af37]" />
              <span>Daftar {teamCount} Tim</span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 tabular-nums">
                {completeTeamsCount}/{teamCount}
              </span>
            </button>
            <button
              onClick={() => setRightTab('pool')}
              className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition ${
                rightTab === 'pool' ? 'bg-[#1d2432] text-white shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-4 h-4 text-rose-500" />
              <span>Pool Pemain</span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 tabular-nums">
                {pool.length}
              </span>
            </button>
          </div>

          {rightTab === 'teams' ? (
            <div className="p-3 overflow-y-auto flex-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2.5 px-1">
                <span>
                  P3=<strong className="text-amber-300">T1</strong> • P4=<strong className="text-sky-300">T2</strong> • P5=
                  <strong className="text-emerald-300">T3</strong>. Klik slot untuk pilih manual.
                </span>
                <span className="text-[#d4af37] font-semibold uppercase">{draftMode}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeTeams.map((team, idx) => {
                  const filled = team.players.filter(Boolean).length;
                  const isComplete = filled === 3;
                  const isActive = currentTarget && currentTarget.teamIndex === idx;
                  const mmrs = team.players.filter((p) => p && typeof p.mmr === 'number').map((p) => p.mmr);
                  const avgMmr = mmrs.length ? Math.round(mmrs.reduce((a, b) => a + b, 0) / mmrs.length) : null;

                  return (
                    <div
                      key={team.id}
                      onClick={() => {
                        if (!isSpinning) {
                          setActiveTeamIndex(idx);
                          setDraftMode('manual');
                        }
                      }}
                      className={`rounded-xl p-3 bg-[#1d2432]/70 border cursor-pointer transition flex flex-col gap-2 ${
                        isActive
                          ? 'border-[#d4af37] shadow-[0_0_16px_rgba(212,175,55,0.2)]'
                          : 'border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-white truncate">{team.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            <span className="text-[#f3d36b] font-medium">{team.kage}</span> • {team.partner}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isComplete
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {isComplete ? 'Lengkap' : `${filled}/3`}
                          </span>
                          {avgMmr !== null && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#0d1017] border border-slate-700 text-[#f3d36b]">
                              Avg {avgMmr}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        {team.players.map((player, sIdx) => {
                          const isNextSlot = isActive && currentTarget.slotIndex === sIdx;
                          if (player) {
                            return (
                              <div
                                key={sIdx}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setManualPickTarget({ teamIndex: idx, slotIndex: sIdx });
                                  setManualPickTier(String(sIdx + 1));
                                  setManualPickSearch('');
                                }}
                                className="group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg bg-[#0d1017]/90 border border-slate-700/80 hover:border-[#d4af37]/60 transition"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <TierBadge tier={player.tier} />
                                  <span className="text-xs font-semibold text-white truncate">{player.name}</span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {typeof player.mmr === 'number' && (
                                    <span className="text-[10px] font-mono text-slate-400">{player.mmr}</span>
                                  )}
                                  <button
                                    onClick={(e) => clearSlotDirectly(idx, sIdx, e)}
                                    className="text-slate-500 hover:text-rose-400 p-0.5"
                                    title="Kembalikan ke pool"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          }
                          return (
                            <button
                              key={sIdx}
                              onClick={(e) => {
                                e.stopPropagation();
                                setManualPickTarget({ teamIndex: idx, slotIndex: sIdx });
                                setManualPickTier(String(sIdx + 1));
                                setManualPickSearch('');
                              }}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-dashed text-xs transition ${
                                isNextSlot
                                  ? 'border-[#d4af37]/70 bg-[#d4af37]/10 text-[#f3d36b]'
                                  : 'border-slate-700/80 bg-[#0d1017]/40 text-slate-500 hover:border-[#d4af37]/50 hover:text-slate-300'
                              }`}
                            >
                              <span className="text-[10px] font-bold">
                                P{sIdx + 3} • T{sIdx + 1}
                              </span>
                              <span className="text-[11px] italic">{isNextSlot ? 'Spin / Pilih...' : '+ Pilih'}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-3 overflow-hidden flex-1 flex flex-col gap-2.5">
              {/* Quick Add */}
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && quickAddPlayer()}
                  placeholder="Tambah nama manual..."
                  className="flex-1 min-w-0 bg-[#0d1017] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                />
                <input
                  type="number"
                  value={quickMmr}
                  onChange={(e) => setQuickMmr(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && quickAddPlayer()}
                  placeholder="MMR"
                  className="w-20 bg-[#0d1017] border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white font-mono focus:outline-none focus:border-[#d4af37]"
                />
                <button
                  onClick={quickAddPlayer}
                  className="px-3 py-2 rounded-xl bg-[#d4af37] hover:bg-[#f3d36b] text-[#0d1017] text-xs font-extrabold shrink-0"
                >
                  +
                </button>
              </div>

              {/* Filter Tabs */}
              <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                {[
                  { key: 'all', label: `Semua (${pool.length})`, active: 'bg-[#d4af37] text-[#0d1017] border-[#d4af37]' },
                  { key: '1', label: `T1 (${pool.filter((p) => p.tier === 1).length})`, active: 'bg-amber-500/25 text-amber-200 border-amber-400' },
                  { key: '2', label: `T2 (${pool.filter((p) => p.tier === 2).length})`, active: 'bg-sky-500/25 text-sky-200 border-sky-400' },
                  { key: '3', label: `T3 (${pool.filter((p) => p.tier === 3).length})`, active: 'bg-emerald-500/25 text-emerald-200 border-emerald-400' },
                ].map((t) => (
                  <button
                    key={t.key}
                    onClick={() => setPoolTabFilter(t.key)}
                    className={`py-1.5 rounded-lg font-bold border transition ${
                      poolTabFilter === t.key ? t.active : 'bg-[#0d1017] text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={poolSearch}
                  onChange={(e) => setPoolSearch(e.target.value)}
                  placeholder="Cari nama atau MMR..."
                  className="w-full bg-[#0d1017] border border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              {/* Pool Table */}
              <div className="flex-1 overflow-y-auto bg-[#0d1017]/60 border border-slate-800 rounded-xl">
                <div className="grid grid-cols-12 px-3 py-2 bg-[#0d1017] text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800 sticky top-0">
                  <div className="col-span-2">Tier</div>
                  <div className="col-span-5">Pemain</div>
                  <div className="col-span-3 text-right">MMR</div>
                  <div className="col-span-2 text-right">Aksi</div>
                </div>
                <div className="divide-y divide-slate-800/70">
                  {filteredPool.length === 0 ? (
                    <div className="text-xs text-slate-500 py-8 text-center">Pool kosong.</div>
                  ) : (
                    filteredPool.map(({ player, idx }) => (
                      <div key={player.uid} className="grid grid-cols-12 items-center px-3 py-2 hover:bg-[#1d2432]/60 text-xs">
                        <div className="col-span-2">
                          <TierBadge tier={player.tier} />
                        </div>
                        <div className="col-span-5 font-semibold text-slate-100 truncate pr-2">{player.name}</div>
                        <div className="col-span-3 text-right font-mono text-slate-300">
                          {typeof player.mmr === 'number' ? player.mmr : '—'}
                        </div>
                        <div className="col-span-2 flex justify-end gap-1">
                          <button
                            onClick={() => {
                              if (!currentTarget) {
                                showToast('Semua slot penuh!', 'error');
                                return;
                              }
                              const nextPool = [...pool];
                              const [picked] = nextPool.splice(idx, 1);
                              const nextTeams = teams.map((t, i) =>
                                i === currentTarget.teamIndex
                                  ? { ...t, players: t.players.map((p, s) => (s === currentTarget.slotIndex ? picked : p)) }
                                  : t
                              );
                              setPool(nextPool);
                              setTeams(nextTeams);
                              setHistory((prev) => [
                                ...prev,
                                { type: 'single', teamIndex: currentTarget.teamIndex, slotIndex: currentTarget.slotIndex, player: picked, prevPlayer: null },
                              ]);
                              showToast(`${picked.name} masuk ke ${teams[currentTarget.teamIndex].name}.`);
                            }}
                            className="w-6 h-6 rounded-md bg-[#d4af37]/15 hover:bg-[#d4af37] text-[#d4af37] hover:text-[#0d1017] flex items-center justify-center"
                            title="Masukkan ke tim aktif"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => {
                              const nextPool = pool.filter((_, i) => i !== idx);
                              const { updatedPool, updatedTeams } = recalcTiers(nextPool, teams, tierConfig);
                              setPool(updatedPool);
                              setTeams(updatedTeams);
                            }}
                            className="w-6 h-6 rounded-md bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white flex items-center justify-center"
                            title="Hapus"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MODAL PEMENANG SPIN */}
      {pendingWinner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#151a24] border-2 border-[#d4af37] rounded-3xl p-6 text-center shadow-2xl relative overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#e03c31] via-[#d4af37] to-[#e03c31]" />
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center mb-3">
              <Crown className="w-8 h-8 text-[#d4af37]" />
            </div>
            <div className="text-xs uppercase tracking-[0.2em] text-[#d4af37] font-bold">PEMAIN TERPILIH</div>
            <div className="text-3xl font-black text-white mt-2">{pendingWinner.player.name}</div>
            <div className="flex items-center justify-center gap-2 mt-2">
              <TierBadge tier={pendingWinner.player.tier} compact={false} />
              <span className="text-xs font-mono text-slate-300 bg-[#0d1017] px-2.5 py-0.5 rounded border border-slate-700">
                MMR: {typeof pendingWinner.player.mmr === 'number' ? pendingWinner.player.mmr : '—'}
              </span>
            </div>
            <div className="inline-flex items-center gap-2 bg-[#0d1017] border border-slate-700 rounded-full px-4 py-1.5 text-xs text-slate-300 mt-3">
              <ArrowRight className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>
                Masuk ke{' '}
                <strong className="text-[#d4af37]">
                  {teams[pendingWinner.teamIndex].name} — Pemain {pendingWinner.slotIndex + 3}
                </strong>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-6">
              <button
                onClick={() => setPendingWinner(null)}
                className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-sm"
              >
                Batal / Ulang
              </button>
              <button
                onClick={confirmWinner}
                className="py-3 rounded-xl bg-gradient-to-r from-[#d4af37] to-amber-500 text-[#0d1017] font-extrabold text-sm"
              >
                Masukkan Tim
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PILIH PEMAIN MANUAL */}
      {manualPickTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#151a24] border border-[#d4af37]/50 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-[#0d1017]/60">
              <div>
                <h3 className="text-base font-bold text-white">Pilih Pemain Manual</h3>
                <p className="text-xs text-[#d4af37]">
                  {teams[manualPickTarget.teamIndex].name} — Pemain {manualPickTarget.slotIndex + 3} (Rekomendasi T
                  {manualPickTarget.slotIndex + 1})
                </p>
              </div>
              <button onClick={() => setManualPickTarget(null)} className="p-1.5 rounded-lg bg-slate-800 text-slate-300">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex flex-col gap-3 overflow-hidden flex-1">
              <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                {['all', '1', '2', '3'].map((k) => (
                  <button
                    key={k}
                    onClick={() => setManualPickTier(k)}
                    className={`py-1.5 rounded-lg font-bold border ${
                      manualPickTier === k ? 'bg-[#d4af37] text-[#0d1017] border-[#d4af37]' : 'bg-[#0d1017] text-slate-400 border-slate-800'
                    }`}
                  >
                    {k === 'all' ? 'Semua' : `Tier ${k}`}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={manualPickSearch}
                onChange={(e) => setManualPickSearch(e.target.value)}
                placeholder="Cari nama atau MMR..."
                className="w-full bg-[#0d1017] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
              <div className="overflow-y-auto flex-1 flex flex-col gap-1.5">
                {pool
                  .map((player, idx) => ({ player, idx }))
                  .filter(({ player }) => {
                    if (manualPickTier !== 'all' && player.tier !== Number(manualPickTier)) return false;
                    if (!manualPickSearch.trim()) return true;
                    return player.name.toLowerCase().includes(manualPickSearch.toLowerCase());
                  })
                  .sort((a, b) => (b.player.mmr ?? -1) - (a.player.mmr ?? -1))
                  .map(({ player, idx }) => (
                    <button
                      key={player.uid}
                      onClick={() => selectManualPlayer(idx)}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#0d1017]/80 hover:bg-[#1d2432] border border-slate-800 hover:border-[#d4af37]/60 transition"
                    >
                      <div className="flex items-center gap-2">
                        <TierBadge tier={player.tier} />
                        <span className="text-xs font-bold text-white">{player.name}</span>
                      </div>
                      <span className="text-xs font-mono text-[#f3d36b]">{player.mmr ?? '—'}</span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL INPUT POOL & ATUR TIER MMR */}
      {showPoolModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl bg-[#151a24] border border-slate-700 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-[#0d1017]/60">
              <div>
                <h3 className="text-base font-bold text-white">Input Pool Pemain &amp; Pembagian Tier MMR</h3>
                <p className="text-xs text-slate-400">Format: Nama [Tab/Spasi] MMR (satu pemain per baris)</p>
              </div>
              <button onClick={() => setShowPoolModal(false)} className="p-1.5 rounded-lg bg-slate-800 text-slate-300">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="bg-[#0d1017] border border-slate-800 rounded-xl p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-white">Metode Pembagian Tier:</span>
                  <div className="flex bg-[#151a24] border border-slate-700 rounded-lg p-1">
                    <button
                      onClick={() => setEditorTierMode('auto')}
                      className={`px-3 py-1 rounded-md font-bold ${
                        editorTierMode === 'auto' ? 'bg-[#d4af37] text-[#0d1017]' : 'text-slate-400'
                      }`}
                    >
                      Auto-Split (Rata 3 Tier)
                    </button>
                    <button
                      onClick={() => setEditorTierMode('custom')}
                      className={`px-3 py-1 rounded-md font-bold ${
                        editorTierMode === 'custom' ? 'bg-[#d4af37] text-[#0d1017]' : 'text-slate-400'
                      }`}
                    >
                      Batas MMR Custom
                    </button>
                  </div>
                </div>
                {editorTierMode === 'custom' && (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="flex items-center justify-between bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                      <span className="font-bold text-amber-300">Tier 1 &ge;</span>
                      <input
                        type="number"
                        value={editorT1Min}
                        onChange={(e) => setEditorT1Min(e.target.value)}
                        className="w-20 bg-[#0d1017] border border-amber-500/40 rounded px-2 py-1 text-right font-mono text-white"
                      />
                    </div>
                    <div className="flex items-center justify-between bg-sky-500/10 border border-sky-500/30 rounded-lg px-3 py-2">
                      <span className="font-bold text-sky-300">Tier 2 &ge;</span>
                      <input
                        type="number"
                        value={editorT2Min}
                        onChange={(e) => setEditorT2Min(e.target.value)}
                        className="w-20 bg-[#0d1017] border border-sky-500/40 rounded px-2 py-1 text-right font-mono text-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              <textarea
                rows={12}
                value={poolModalText}
                onChange={(e) => setPoolModalText(e.target.value)}
                placeholder={'chan\t5802\ndils24\t5651\n50p\t5600'}
                className="w-full bg-[#0d1017] border border-slate-700 rounded-xl p-3 text-xs font-mono text-slate-200 focus:outline-none focus:border-[#d4af37]"
              />
            </div>
            <div className="px-6 py-4 border-t border-slate-800 bg-[#0d1017]/60 flex justify-end gap-3">
              <button onClick={() => setShowPoolModal(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold">
                Batal
              </button>
              <button onClick={savePoolModal} className="px-5 py-2 rounded-xl bg-[#d4af37] text-[#0d1017] text-xs font-extrabold">
                Simpan Pool &amp; Tier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT TIM */}
      {showTeamsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-3xl bg-[#151a24] border border-slate-700 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-[#0d1017]/60">
              <h3 className="text-base font-bold text-white">Edit {teamCount} Tim (Nama, Kage, Partner)</h3>
              <div className="flex items-center gap-2">
                <div className="flex bg-[#151a24] border border-slate-700 rounded-lg p-1 text-xs">
                  <button
                    onClick={() => setTeamsEditorView('form')}
                    className={`px-3 py-1 rounded font-bold ${
                      teamsEditorView === 'form' ? 'bg-[#d4af37] text-[#0d1017]' : 'text-slate-400'
                    }`}
                  >
                    Form Tabel
                  </button>
                  <button
                    onClick={() => setTeamsEditorView('paste')}
                    className={`px-3 py-1 rounded font-bold ${
                      teamsEditorView === 'paste' ? 'bg-[#d4af37] text-[#0d1017]' : 'text-slate-400'
                    }`}
                  >
                    Paste Massal
                  </button>
                </div>
                <button onClick={() => setShowTeamsModal(false)} className="p-1.5 rounded-lg bg-slate-800 text-slate-300">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1">
              {teamsEditorView === 'form' ? (
                <div className="space-y-2">
                  {teamsDraftEdit.map((t, i) => (
                    <div key={i} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-1 text-center text-xs font-bold text-slate-500">{i + 1}</div>
                      <input
                        value={t.name}
                        onChange={(e) => {
                          const next = [...teamsDraftEdit];
                          next[i] = { ...next[i], name: e.target.value };
                          setTeamsDraftEdit(next);
                        }}
                        className="col-span-4 bg-[#0d1017] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        value={t.kage}
                        onChange={(e) => {
                          const next = [...teamsDraftEdit];
                          next[i] = { ...next[i], kage: e.target.value };
                          setTeamsDraftEdit(next);
                        }}
                        className="col-span-3 bg-[#0d1017] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-[#f3d36b]"
                      />
                      <input
                        value={t.partner}
                        onChange={(e) => {
                          const next = [...teamsDraftEdit];
                          next[i] = { ...next[i], partner: e.target.value };
                          setTeamsDraftEdit(next);
                        }}
                        className="col-span-4 bg-[#0d1017] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={14}
                  value={teamsPasteText}
                  onChange={(e) => setTeamsPasteText(e.target.value)}
                  placeholder={'Tim 1\tKage 1\tPartner 1'}
                  className="w-full bg-[#0d1017] border border-slate-700 rounded-xl p-3 text-xs font-mono text-slate-200"
                />
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-800 bg-[#0d1017]/60 flex justify-end gap-3">
              <button onClick={() => setShowTeamsModal(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold">
                Batal
              </button>
              <button onClick={saveTeamsModal} className="px-5 py-2 rounded-xl bg-[#d4af37] text-[#0d1017] text-xs font-extrabold">
                Simpan {teamCount} Tim
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL RESET */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-[#151a24] border border-rose-500/50 rounded-2xl p-6 text-center">
            <h3 className="text-lg font-bold text-white">Reset Semua Draft?</h3>
            <p className="text-xs text-slate-400 mt-1.5">
              Semua pemain di slot Pemain 3, 4, dan 5 akan dikosongkan dan dikembalikan ke pool.
            </p>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowResetModal(false)} className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-sm font-semibold">
                Batal
              </button>
              <button onClick={confirmReset} className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-bold">
                Ya, Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 bg-[#151a24] border border-[#d4af37]/50 text-white px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold">
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-500" />
          ) : toast.type === 'info' ? (
            <Info className="w-4 h-4 text-sky-400" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#d4af37]" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
