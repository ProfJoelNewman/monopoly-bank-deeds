import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Landmark,
  Play,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { getLastSavedHostRoom } from '../store/useMonopolySession';
import { QrShareModal } from './QrShareModal';

interface LandingScreenProps {
  onStartNewBanker: () => void;
  onResumeBanker: (roomCode: string) => void;
  onJoinAsPlayer: (roomCode: string) => void;
  onLaunchDemoMode: () => void;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({
  onStartNewBanker,
  onResumeBanker,
  onJoinAsPlayer,
  onLaunchDemoMode,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [showAppQr, setShowAppQr] = useState(false);
  const savedRoom = getLastSavedHostRoom();

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    onJoinAsPlayer(joinCode.trim().toUpperCase());
  };

  return (
    <div className="min-h-screen bg-[#0D1311] text-[#F5F7F6] flex flex-col justify-between px-4 py-8 sm:py-12">
      <div className="max-w-4xl w-full mx-auto space-y-8">
        {/* Luxury Boardroom Header */}
        <header className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141D1A] border border-[#D4AF37]/40 text-[#D4AF37] text-xs font-semibold tracking-wider uppercase">
            <Landmark className="w-3.5 h-3.5" />
            Real-Time Family Board Game Banking Infrastructure
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#F5F7F6]">
            Monopoly <span className="text-[#D4AF37]">Bank &amp; Deeds</span>
          </h1>

          <p className="text-sm sm:text-base text-[#98ABA4] max-w-2xl mx-auto leading-relaxed">
            Authoritative Banker command center, live mobile Title Deed wallets, automatic rent
            &amp; building calculators, Free Parking vault, and instant QR phone pairing.
          </p>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowAppQr(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#141D1A] border border-white/15 hover:border-[#D4AF37]/60 text-xs font-semibold text-[#E5ECE9] transition"
            >
              <QrCode className="w-4 h-4 text-[#D4AF37]" />
              Show App QR Code &amp; Share Link
            </button>
          </div>
        </header>

        {/* Main Entry Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1: Banker Portal */}
          <div className="rounded-2xl bg-[#141D1A] border border-[#D4AF37]/45 p-6 flex flex-col justify-between shadow-xl">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]">
                <Building2 className="w-6 h-6" />
              </div>
              <h2 className="font-display text-xl font-bold text-[#F5F7F6]">Banker Portal</h2>
              <p className="text-xs text-[#98ABA4] leading-relaxed">
                Host the authoritative Bank Vault, display the Table Join QR code, issue deeds &amp;
                auctions, manage Free Parking, and undo mistakes.
              </p>
            </div>

            <div className="pt-6 space-y-2.5">
              <button
                type="button"
                onClick={onStartNewBanker}
                className="w-full py-3 px-4 rounded-xl bg-[#D4AF37] text-[#0D1311] font-bold text-sm hover:bg-[#F3D678] transition flex items-center justify-center gap-2"
              >
                Open New Bank Vault
                <ArrowRight className="w-4 h-4" />
              </button>

              {savedRoom && (
                <button
                  type="button"
                  onClick={() => onResumeBanker(savedRoom)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0D1311] border border-[#D4AF37]/35 text-[#F3D678] font-semibold text-xs hover:bg-[#1A2622] transition flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Resume Room {savedRoom}
                </button>
              )}
            </div>
          </div>

          {/* Card 2: Join Player Wallet on Phone */}
          <div className="rounded-2xl bg-[#141D1A] border border-white/10 p-6 flex flex-col justify-between shadow-xl">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <Smartphone className="w-6 h-6" />
              </div>
              <h2 className="font-display text-xl font-bold text-[#F5F7F6]">Player Phone</h2>
              <p className="text-xs text-[#98ABA4] leading-relaxed">
                Scan the Banker&apos;s QR code with your phone camera, or enter the 5-letter Room
                Code below to open your personal wallet &amp; deeds.
              </p>
            </div>

            <form onSubmit={handleJoinSubmit} className="pt-6 space-y-2.5">
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ENTER ROOM CODE"
                aria-label="Room Code"
                className="w-full py-2.5 px-3.5 rounded-xl bg-[#0D1311] border border-white/15 text-center font-currency text-base tracking-[0.2em] text-[#D4AF37] placeholder:text-[#98ABA4]/50 placeholder:tracking-normal focus:outline-none focus:border-emerald-400"
              />
              <button
                type="submit"
                disabled={!joinCode.trim()}
                className="w-full py-3 px-4 rounded-xl bg-emerald-500 text-[#0D1311] font-bold text-sm hover:bg-emerald-400 transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Connect Player Wallet
              </button>
            </form>
          </div>

          {/* Card 3: Local Solo / Demo Mode */}
          <div className="rounded-2xl bg-[#141D1A] border border-white/10 p-6 flex flex-col justify-between shadow-xl">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-center text-sky-400">
                <Sparkles className="w-6 h-6" />
              </div>
              <h2 className="font-display text-xl font-bold text-[#F5F7F6]">
                Local Solo / Demo Mode
              </h2>
              <p className="text-xs text-[#98ABA4] leading-relaxed">
                Instant 4-player family table with a 1-tap simulated device switcher bar at the top—
                test every Monopoly transaction or play pass-and-play on one device.
              </p>
            </div>

            <div className="pt-6">
              <button
                type="button"
                onClick={onLaunchDemoMode}
                className="w-full py-3 px-4 rounded-xl bg-[#1A2622] border border-sky-400/40 text-sky-300 font-bold text-sm hover:bg-sky-500/20 transition flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                Launch Interactive Demo
              </button>
            </div>
          </div>
        </div>

        {/* Feature Assurance Strip */}
        <div className="rounded-2xl bg-[#141D1A]/70 border border-white/10 p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#98ABA4]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span>Host-authoritative ledger prevents race conditions &amp; negative balances</span>
          </div>
          <div className="flex items-center gap-2.5">
            <QrCode className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>PeerJS WebRTC P2P + Cloud WSS auto-failover works across Wi-Fi &amp; 5G</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Landmark className="w-4 h-4 text-sky-400 shrink-0" />
            <span>All 28 official US deeds, 32 houses / 12 hotels, trades, auctions &amp; Undo</span>
          </div>
        </div>
      </div>

      <footer className="text-center text-xs text-[#98ABA4]/60 pt-8">
        Monopoly Bank &amp; Deeds • Built for Family Game Night
      </footer>

      {showAppQr && <QrShareModal onClose={() => setShowAppQr(false)} />}
    </div>
  );
};
