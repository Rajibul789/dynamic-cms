'use client';

import { useEffect, useState } from 'react';
import Link                    from 'next/link';

// ─── SVG Illustration ─────────────────────────────────────────────────────────

function MaintenanceIllustration() {
  return (
    <div className="relative w-48 h-48 mx-auto mb-8">
      <svg
        viewBox="0 0 200 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        {/* Background circle */}
        <circle cx="100" cy="100" r="95" fill="#1e293b" stroke="#334155" strokeWidth="2" />

        {/* Gear large */}
        <g transform="translate(60, 55)">
          <circle cx="25" cy="25" r="15" fill="#2563eb" opacity="0.8" />
          <circle cx="25" cy="25" r="8" fill="#1e293b" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle, i) => (
            <rect
              key={i}
              x="22" y="-2"
              width="6" height="10"
              rx="2"
              fill="#2563eb"
              opacity="0.8"
              transform={`rotate(${angle} 25 25)`}
            />
          ))}
        </g>

        {/* Gear small */}
        <g transform="translate(108, 88)">
          <circle cx="16" cy="16" r="10" fill="#3b82f6" opacity="0.7" />
          <circle cx="16" cy="16" r="5" fill="#1e293b" />
          {[0, 60, 120, 180, 240, 300].map((angle, i) => (
            <rect
              key={i}
              x="13.5" y="-1"
              width="5" height="8"
              rx="1.5"
              fill="#3b82f6"
              opacity="0.7"
              transform={`rotate(${angle} 16 16)`}
            />
          ))}
        </g>

        {/* Wrench */}
        <g transform="translate(95, 110) rotate(-35)">
          <rect x="0" y="0" width="8" height="40" rx="4" fill="#64748b" />
          <rect x="-6" y="0" width="20" height="12" rx="3" fill="#64748b" />
          <circle cx="7" cy="6" r="4" fill="#1e293b" />
        </g>

        {/* Screwdriver */}
        <g transform="translate(115, 58) rotate(30)">
          <rect x="2" y="0" width="6" height="35" rx="3" fill="#475569" />
          <rect x="0" y="0" width="10" height="14" rx="3" fill="#60a5fa" />
          <rect x="3.5" y="35" width="3" height="10" rx="1" fill="#94a3b8" />
        </g>

        {/* Sparkles / stars */}
        <circle cx="45" cy="40" r="3" fill="#60a5fa" opacity="0.6" />
        <circle cx="155" cy="50" r="2" fill="#93c5fd" opacity="0.5" />
        <circle cx="160" cy="145" r="3" fill="#60a5fa" opacity="0.4" />
        <circle cx="40" cy="155" r="2" fill="#93c5fd" opacity="0.5" />

        {/* Progress arc at bottom */}
        <path
          d="M 30 165 Q 100 190 170 165"
          stroke="#2563eb"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          opacity="0.4"
          strokeDasharray="6 4"
        />
      </svg>

      {/* Animated ping dot */}
      <div className="absolute top-4 right-6">
        <span className="relative flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full
                           bg-blue-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-3 w-3 bg-blue-500" />
        </span>
      </div>
    </div>
  );
}

// ─── Countdown timer ──────────────────────────────────────────────────────────

function Countdown({ targetTime }) {
  const [remaining, setRemaining] = useState('');

  useEffect(() => {
    if (!targetTime) return;
    const target = new Date(targetTime).getTime();

    const tick = () => {
      const now  = Date.now();
      const diff = target - now;
      if (diff <= 0) { setRemaining('Any moment now'); return; }

      const h = Math.floor(diff / 3_600_000);
      const m = Math.floor((diff % 3_600_000) / 60_000);
      const s = Math.floor((diff % 60_000) / 1_000);

      setRemaining(
        h > 0
          ? `${h}h ${String(m).padStart(2, '0')}m remaining`
          : `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s remaining`,
      );
    };

    tick();
    const id = setInterval(tick, 1_000);
    return () => clearInterval(id);
  }, [targetTime]);

  if (!remaining) return null;

  return (
    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full
                    bg-blue-500/10 border border-blue-500/20 text-blue-300 text-sm font-mono">
      <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
      {remaining}
    </div>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export default function MaintenancePage() {
  const [settings, setSettings] = useState({
    message:     'We are performing scheduled maintenance.',
    returnTime:  null,
  });
  const [loaded, setLoaded] = useState(false);

  // Fetch current maintenance message and estimated return time
  useEffect(() => {
    fetch('/api/system/status')
      .then((r) => r.json())
      .then((data) => {
        setSettings({
          message:    data.maintenanceMessage || 'We are performing scheduled maintenance.',
          returnTime: data.estimatedReturn    || null,
        });
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, []);

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-6 py-12"
      style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)',
      }}
    >
      {/* Card */}
      <div className="w-full max-w-lg text-center animate-fade-in-up">

        {/* SVG Illustration */}
        <MaintenanceIllustration />

        {/* Title */}
        <h1 className="text-4xl sm:text-5xl font-extrabold text-white tracking-tight mb-3">
          Under Maintenance
        </h1>

        {/* Subtitle */}
        <p className="text-xl text-slate-400 font-medium mb-4">
          We're working on something great.
        </p>

        {/* Custom admin message */}
        {loaded && (
          <p className="text-slate-300 text-base leading-relaxed mb-6 max-w-md mx-auto">
            {settings.message}
          </p>
        )}

        {/* Countdown if estimated return time is set */}
        {settings.returnTime && (
          <div className="mb-6">
            <Countdown targetTime={settings.returnTime} />
          </div>
        )}

        {/* Status indicators */}
        <div className="flex items-center justify-center gap-6 mb-8 flex-wrap">
          {[
            { label: 'Database',   status: 'operational' },
            { label: 'API',        status: 'maintenance'  },
            { label: 'Frontend',   status: 'maintenance'  },
          ].map(({ label, status }) => (
            <div key={label} className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  status === 'operational'
                    ? 'bg-emerald-400'
                    : 'bg-amber-400 animate-pulse'
                }`}
              />
              <span className="text-slate-400 text-sm">{label}</span>
            </div>
          ))}
        </div>

        {/* Contact / Admin link */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <a
            href="mailto:support@hysservices.com"
            className="px-5 py-2.5 rounded-xl bg-white/5 border border-white/10
                       text-slate-300 hover:text-white hover:bg-white/10
                       text-sm font-medium transition-all duration-150"
          >
            Contact Support
          </a>
          <Link
            href="/admin/login"
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500
                       text-white text-sm font-semibold transition-all duration-150 shadow-lg"
          >
            Admin Login
          </Link>
        </div>

        {/* Footer */}
        <p className="mt-10 text-slate-600 text-xs">
          HYS Services — we'll be back shortly.
        </p>
      </div>
    </div>
  );
}