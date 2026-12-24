'use client';

import { useEffect, useRef, useState } from 'react';

const COLORS = [
  '#e11d48', '#2563eb', '#059669', '#d97706',
  '#7c3aed', '#0891b2', '#db2777', '#4f46e5',
  '#ea580c', '#16a34a', '#9333ea', '#0284c7'
];

export default function SpinWheel({ items, onWinner }) {
  const canvasRef = useRef(null);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    const center = size / 2;
    const radius = center - 10;

    ctx.clearRect(0, 0, size, size);

    if (!items || items.length === 0) {
      ctx.beginPath();
      ctx.arc(center, center, radius, 0, 2 * Math.PI);
      ctx.fillStyle = '#1f2937';
      ctx.fill();
      ctx.fillStyle = '#9ca3af';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Pool Kosong', center, center);
      return;
    }

    const arc = (2 * Math.PI) / items.length;

    items.forEach((item, i) => {
      const angle = rotation + i * arc;
      ctx.beginPath();
      ctx.moveTo(center, center);
      ctx.arc(center, center, radius, angle, angle + arc);
      ctx.closePath();
      ctx.fillStyle = COLORS[i % COLORS.length];
      ctx.fill();
      ctx.strokeStyle = '#0b0e14';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.translate(center, center);
      ctx.rotate(angle + arc / 2);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      const label = item.label.length > 14 ? item.label.slice(0, 14) + '…' : item.label;
      ctx.fillText(label, radius - 16, 5);
      ctx.restore();
    });

    // Center dot
    ctx.beginPath();
    ctx.arc(center, center, 18, 0, 2 * Math.PI);
    ctx.fillStyle = '#0b0e14';
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.stroke();
  }, [items, rotation]);

  const spin = () => {
    if (spinning || !items || items.length === 0) return;
    setSpinning(true);

    const spinAngle = Math.random() * Math.PI * 2 + Math.PI * 10; // min 5 full rotations
    const startRotation = rotation;
    const duration = 3500;
    const startTime = performance.now();

    const animate = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // easeOutQuart
      const ease = 1 - Math.pow(1 - progress, 4);
      const currentRot = startRotation + spinAngle * ease;
      setRotation(currentRot);

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        setSpinning(false);
        const normalized = ((2 * Math.PI) - (currentRot % (2 * Math.PI))) % (2 * Math.PI);
        const arc = (2 * Math.PI) / items.length;
        const winnerIndex = Math.floor(normalized / arc) % items.length;
        onWinner(items[winnerIndex]);
      }
    };

    requestAnimationFrame(animate);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative">
        {/* Pointer on the right (0 radians) */}
        <div
          className="absolute right-[-14px] top-1/2 -translate-y-1/2 z-10 w-0 h-0"
          style={{
            borderTop: '12px solid transparent',
            borderBottom: '12px solid transparent',
            borderRight: '22px solid #f59e0b',
          }}
        />
        <canvas
          ref={canvasRef}
          width={360}
          height={360}
          className="rounded-full shadow-2xl max-w-full h-auto"
        />
      </div>

      <button
        onClick={spin}
        disabled={spinning || !items || items.length === 0}
        className="px-8 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-black font-black tracking-wide uppercase transition shadow-lg"
      >
        {spinning ? 'Memutar...' : 'SPIN WHEEL!'}
      </button>
    </div>
  );
}
