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
    <div className="min-h-screen text-white flex flex-col justify-between px-4 py-8 sm:py-12">
      <div className="max-w-5xl w-full mx-auto space-y-9">
        {/* Vibrant High-Contrast Hero Header */}
        <header className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#1D392E] border-2 border-[#FFD15C]/65 text-[#FFD15C] text-xs sm:text-sm font-extrabold tracking-wider uppercase shadow-lg">
            <Landmark className="w-4 h-4" />
            Real-Time Family Board Game Banking Infrastructure
          </div>

          <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white drop-shadow">
            Monopoly <span className="text-[#FFD15C]">Bank &amp; Deeds</span>
          </h1>

          <p className="text-base sm:text-lg text-[#D7EBE2] max-w-2xl mx-auto leading-relaxed font-medium">
            High-visibility Banker command center, live mobile Title Deed wallets, automatic rent
            &amp; building calculators, Free Parking vault, and instant QR phone pairing.
          </p>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowAppQr(true)}
              className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-[#1C382D] border-2 border-[#FFD15C]/70 hover:bg-[#244739] text-sm font-extrabold text-white shadow-lg transition"
            >
              <QrCode className="w-5 h-5 text-[#FFD15C]" />
              Show App QR Code &amp; Share Link
            </button>
          </div>
        </header>

        {/* Main Entry Grid — Bold Color-Accented Elevated Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Banker Portal */}
          <div className="vault-card-gold rounded-3xl overflow-hidden flex flex-col justify-between">
            <div className="h-2.5 bg-gradient-to-r from-[#FFD15C] via-[#F59E0B] to-[#FFD15C]" />
            <div className="p-6 flex-1 flex flex-col justify-between space-y-6">
              <div className="space-y-3.5">
                <div className="w-14 h-14 rounded-2xl bg-[#FFD15C]/20 border-2 border-[#FFD15C] flex items-center justify-center text-[#FFD15C] shadow-md">
                  <Building2 className="w-7 h-7" />
                </div>
                <h2 className="font-display text-2xl font-extrabold text-white">Banker Portal</h2>
                <p className="text-sm sm:text-base text-[#D7EBE2] leading-relaxed">
                  Host the authoritative Bank Vault, display the Table Join QR code, issue deeds
                  &amp; auctions, manage Free Parking, and undo mistakes.
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={onStartNewBanker}
                  className="w-full py-3.5 px-5 rounded-2xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-base hover:bg-[#FFE08A] shadow-lg shadow-[#FFD15C]/20 transition flex items-center justify-center gap-2"
                >
                  Open New Bank Vault
                  <ArrowRight className="w-5 h-5" />
                </button>

                {savedRoom && (
                  <button
                    type="button"
                    onClick={() => onResumeBanker(savedRoom)}
                    className="w-full py-3 px-4 rounded-2xl bg-[#0F2019] border-2 border-[#FFD15C]/60 text-[#FFE08A] font-extrabold text-sm hover:bg-[#193328] transition flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Resume Room {savedRoom}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Card 2: Join Player Wallet on Phone */}
          <div className="vault-card rounded-3xl overflow-hidden flex flex-col justify-between border-2 border-emerald-400/55">
            <div className="h-2.5 bg-gradient-to-r from-emerald-400 via-green-500 to-emerald-400" />
            <div className="p-6 flex-1 flex flex-col justify-between space-y-6">
              <div className="space-y-3.5">
                <div className="w-14 h-14 rounded-2xl bg-emerald-400/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-300 shadow-md">
                  <Smartphone className="w-7 h-7" />
                </div>
                <h2 className="font-display text-2xl font-extrabold text-white">Player Phone</h2>
                <p className="text-sm sm:text-base text-[#D7EBE2] leading-relaxed">
                  Scan the Banker&apos;s QR code with your phone camera, or enter the 5-letter Room
                  Code below to open your personal wallet &amp; deeds.
                </p>
              </div>

              <form onSubmit={handleJoinSubmit} className="space-y-3">
                <input
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ENTER ROOM CODE"
                  aria-label="Room Code"
                  className="w-full py-3 px-4 rounded-2xl bg-[#0B1712] border-2 border-emerald-400/50 text-center font-currency font-extrabold text-lg tracking-[0.22em] text-[#FFD15C] placeholder:text-[#A9C7BA] placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:border-emerald-300"
                />
                <button
                  type="submit"
                  disabled={!joinCode.trim()}
                  className="w-full py-3.5 px-5 rounded-2xl bg-emerald-400 text-[#0B1712] font-extrabold text-base hover:bg-emerald-300 shadow-lg shadow-emerald-500/20 transition disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Connect Player Wallet
                </button>
              </form>
            </div>
          </div>

          {/* Card 3: Local Solo / Demo Mode */}
          <div className="vault-card rounded-3xl overflow-hidden flex flex-col justify-between border-2 border-sky-400/55">
            <div className="h-2.5 bg-gradient-to-r from-sky-400 via-cyan-400 to-sky-400" />
            <div className="p-6 flex-1 flex flex-col justify-between space-y-6">
              <div className="space-y-3.5">
                <div className="w-14 h-14 rounded-2xl bg-sky-400/20 border-2 border-sky-400 flex items-center justify-center text-sky-300 shadow-md">
                  <Sparkles className="w-7 h-7" />
                </div>
                <h2 className="font-display text-2xl font-extrabold text-white">
                  Local Solo / Demo Mode
                </h2>
                <p className="text-sm sm:text-base text-[#D7EBE2] leading-relaxed">
                  Instant 4-player family table with a 1-tap simulated device switcher bar at the
                  top—test every Monopoly transaction or play pass-and-play.
                </p>
              </div>

              <div>
                <button
                  type="button"
                  onClick={onLaunchDemoMode}
                  className="w-full py-3.5 px-5 rounded-2xl bg-sky-400 text-[#0B1712] font-extrabold text-base hover:bg-sky-300 shadow-lg shadow-sky-500/20 transition flex items-center justify-center gap-2"
                >
                  <Play className="w-5 h-5 fill-current" />
                  Launch Interactive Demo
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* High-Visibility Feature Strip */}
        <div className="vault-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm text-[#E2F2EB] font-medium">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-[#FFD15C] shrink-0" />
            <span>Host-authoritative ledger prevents race conditions &amp; negative balances</span>
          </div>
          <div className="flex items-center gap-3">
            <QrCode className="w-6 h-6 text-emerald-400 shrink-0" />
            <span>PeerJS WebRTC P2P + Cloud WSS auto-failover across Wi-Fi &amp; 5G</span>
          </div>
          <div className="flex items-center gap-3">
            <Landmark className="w-6 h-6 text-sky-400 shrink-0" />
            <span>All 28 classic Title Deeds, 32 houses / 12 hotels, trades, auctions &amp; Undo</span>
          </div>
        </div>
      </div>

      <footer className="text-center text-sm text-[#B8D4C8] pt-8 font-medium">
        Monopoly Bank &amp; Deeds • Built for Family Game Night
      </footer>

      {showAppQr && <QrShareModal onClose={() => setShowAppQr(false)} />}
    </div>
  );
};
