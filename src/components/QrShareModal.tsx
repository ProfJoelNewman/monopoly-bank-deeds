import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, QrCode, Share2, Smartphone, Users, X } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import QRCode from 'qrcode';
import { PLAYER_TOKENS } from '../data/properties';
import { buildRoomJoinUrl, LIVE_REPO_URL } from '../sync/realtimeSync';
import type { Player } from '../types/monopoly';

interface QrShareModalProps {
  roomCode?: string;
  players?: Player[];
  initialSelectedPlayerId?: string | null;
  onClose: () => void;
}

async function downloadBrandedQrPng(
  targetUrl: string,
  title: string,
  subtitle: string,
  roomCode?: string,
) {
  const qrDataUrl = await QRCode.toDataURL(targetUrl, {
    width: 680,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: { dark: '#0B1712', light: '#FFFFFF' },
  });

  const img = new Image();
  img.src = qrDataUrl;
  await new Promise((res) => {
    img.onload = res;
    img.onerror = res;
  });

  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1140;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#1B352B');
  grad.addColorStop(1, '#0E1D17');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#FFD15C';
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

  ctx.fillStyle = '#FFD15C';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MONOPOLY BANK & DEEDS', canvas.width / 2, 112);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(title, canvas.width / 2, 180);

  ctx.fillStyle = '#D7EBE2';
  ctx.font = '27px sans-serif';
  ctx.fillText(subtitle, canvas.width / 2, 230);

  const box = 600;
  const bx = (canvas.width - box) / 2;
  const by = 270;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(bx, by, box, box, 28);
  ctx.fill();
  ctx.drawImage(img, bx + 28, by + 28, box - 56, box - 56);

  if (roomCode) {
    ctx.fillStyle = '#FFD15C';
    ctx.font = 'bold 42px monospace';
    ctx.fillText(`ROOM CODE: ${roomCode}`, canvas.width / 2, 948);
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(targetUrl.replace(/^https?:\/\//, ''), canvas.width / 2, 1006);

  ctx.fillStyle = '#D7EBE2';
  ctx.font = '22px sans-serif';
  ctx.fillText('Scan with iPhone or Android camera to open your wallet', canvas.width / 2, 1058);

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = roomCode ? `monopoly-room-${roomCode}-qr.png` : 'monopoly-bank-deeds-qr.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

export const QrShareModal: React.FC<QrShareModalProps> = ({
  roomCode,
  players = [],
  initialSelectedPlayerId = null,
  onClose,
}) => {
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(initialSelectedPlayerId);
  const [copied, setCopied] = useState(false);

  const selectedPlayer = useMemo(
    () => players.find((p) => p.id === selectedPlayerId) ?? null,
    [players, selectedPlayerId],
  );

  const shareUrl = useMemo(() => {
    if (!roomCode) return LIVE_REPO_URL;
    return buildRoomJoinUrl(roomCode, selectedPlayer?.id);
  }, [roomCode, selectedPlayer]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // fallback
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: selectedPlayer
            ? `${selectedPlayer.name}'s Monopoly Wallet (${roomCode})`
            : roomCode
              ? `Join Monopoly Room ${roomCode}`
              : 'Monopoly Bank & Deeds',
          text: selectedPlayer
            ? `Tap to open ${selectedPlayer.name}'s Monopoly wallet in Room ${roomCode}:`
            : roomCode
              ? `Tap or scan to join our Monopoly Bank & Deeds game (Room ${roomCode}):`
              : 'Open Monopoly Bank & Deeds:',
          url: shareUrl,
        });
        return;
      } catch {
        // user dismissed
      }
    }
    void handleCopy();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Join QR Code and Shareable Links"
    >
      <div className="w-full max-w-xl vault-card-gold rounded-3xl overflow-hidden my-auto">
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/15 bg-[#0F2019]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFD15C]/20 border-2 border-[#FFD15C] flex items-center justify-center text-[#FFD15C]">
              <QrCode className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-wide">
                {roomCode ? `Join Room ${roomCode}` : 'Share Monopoly Bank & Deeds'}
              </h2>
              <p className="text-xs sm:text-sm text-[#D7EBE2]">
                Scan QR with phone camera or text a 1-tap join link
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2.5 rounded-xl text-[#D7EBE2] hover:text-white hover:bg-white/15 transition"
            aria-label="Close modal"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Mode selector: General Room Link vs Individual Player Direct Link */}
          {roomCode && players.length > 0 && (
            <div>
              <div className="text-xs sm:text-sm uppercase tracking-wider font-extrabold text-[#FFD15C] mb-2.5 flex items-center gap-2">
                <Users className="w-4 h-4" />
                <span>Choose QR Target (Lobby or Direct Player Wallet)</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setSelectedPlayerId(null)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold border-2 transition ${
                    selectedPlayerId === null
                      ? 'bg-[#FFD15C] text-[#0B1712] border-[#FFD15C]'
                      : 'bg-[#0B1712] text-white border-white/20 hover:border-[#FFD15C]'
                  }`}
                >
                  All Players Lobby
                </button>
                {players.map((p) => {
                  const tok = PLAYER_TOKENS.find((t) => t.id === p.token);
                  return (
                    <button
                      key={p.id}
                      onClick={() => setSelectedPlayerId(p.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold border-2 transition ${
                        selectedPlayerId === p.id
                          ? 'bg-[#FFD15C] text-[#0B1712] border-[#FFD15C]'
                          : 'bg-[#0B1712] text-white border-white/20 hover:border-[#FFD15C]'
                      }`}
                    >
                      {tok?.emoji} {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Crisp White QR Pad */}
          <div className="flex flex-col items-center justify-center rounded-2xl bg-[#0B1712] border-2 border-[#FFD15C]/45 p-5">
            {roomCode && (
              <div className="mb-3 text-center">
                <span className="text-xs uppercase tracking-widest font-bold text-[#D7EBE2] block">
                  {selectedPlayer ? `${selectedPlayer.name}'s Personal Seat` : 'Table Room Code'}
                </span>
                <span className="font-currency text-4xl font-extrabold tracking-[0.22em] text-[#FFD15C]">
                  {roomCode}
                </span>
              </div>
            )}

            <div className="p-4 bg-white rounded-2xl shadow-2xl">
              <QRCodeCanvas
                value={shareUrl}
                size={240}
                level="H"
                bgColor="#FFFFFF"
                fgColor="#0B1712"
              />
            </div>

            <p className="mt-3.5 text-sm text-center text-[#E2F2EB] font-medium max-w-sm">
              {selectedPlayer
                ? `Scanning this QR opens ${selectedPlayer.name}'s wallet directly in Room ${roomCode}.`
                : roomCode
                  ? 'Every player scans this QR on their phone to pick or join their wallet.'
                  : 'Scan to open Monopoly Bank & Deeds on any phone or tablet.'}
            </p>
          </div>

          {/* Copyable URL Box */}
          <div className="flex items-center gap-2.5 rounded-2xl bg-[#0B1712] border-2 border-white/20 px-4 py-3">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Shareable join URL"
              className="w-full bg-transparent text-sm font-currency font-bold text-[#FFD15C] focus:outline-none truncate"
            />
            <button
              onClick={handleCopy}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFD15C] text-[#0B1712] hover:bg-[#FFE08A] text-sm font-extrabold transition"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleNativeShare}
              className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-[#FFD15C] text-[#0B1712] font-extrabold text-sm sm:text-base hover:bg-[#FFE08A] shadow-lg transition"
            >
              <Share2 className="w-5 h-5" />
              Share Join Link
            </button>
            <button
              onClick={() =>
                void downloadBrandedQrPng(
                  shareUrl,
                  selectedPlayer ? `${selectedPlayer.name}'s Wallet` : 'Monopoly Bank & Deeds',
                  selectedPlayer
                    ? `Direct Player Seat • Room ${roomCode}`
                    : 'Scan to Join Live Family Table',
                  roomCode,
                )
              }
              className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-[#1E3A2F] border-2 border-white/25 text-white font-extrabold text-sm sm:text-base hover:border-[#FFD15C] transition"
            >
              <Download className="w-5 h-5 text-[#FFD15C]" />
              Save QR Card
            </button>
          </div>

          {/* Install PWA Hint */}
          <div className="rounded-2xl bg-[#0B1712] border border-white/15 px-4 py-3 flex items-start gap-3 text-xs sm:text-sm text-[#D7EBE2]">
            <Smartphone className="w-5 h-5 text-[#FFD15C] shrink-0 mt-0.5" />
            <span>
              <strong className="text-white">Full-Screen Tip:</strong> On iPhone Safari tap{' '}
              <em>Share → Add to Home Screen</em>; on Android Chrome tap <em>⋮ → Install App</em>.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
