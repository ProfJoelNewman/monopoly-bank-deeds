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
    color: { dark: '#0D1311', light: '#FFFFFF' },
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
  grad.addColorStop(0, '#141D1A');
  grad.addColorStop(1, '#0D1311');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

  ctx.fillStyle = '#D4AF37';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MONOPOLY RESERVE INFRASTRUCTURE', canvas.width / 2, 112);

  ctx.fillStyle = '#F5F7F6';
  ctx.font = 'bold 50px Georgia, serif';
  ctx.fillText(title, canvas.width / 2, 178);

  ctx.fillStyle = '#98ABA4';
  ctx.font = '26px sans-serif';
  ctx.fillText(subtitle, canvas.width / 2, 228);

  const box = 600;
  const bx = (canvas.width - box) / 2;
  const by = 270;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(bx, by, box, box, 28);
  ctx.fill();
  ctx.drawImage(img, bx + 28, by + 28, box - 56, box - 56);

  if (roomCode) {
    ctx.fillStyle = '#D4AF37';
    ctx.font = 'bold 38px monospace';
    ctx.fillText(`ROOM CODE: ${roomCode}`, canvas.width / 2, 945);
  }

  ctx.fillStyle = '#C9D6D1';
  ctx.font = '21px monospace';
  ctx.fillText(targetUrl.replace(/^https?:\/\//, ''), canvas.width / 2, 1005);

  ctx.fillStyle = '#98ABA4';
  ctx.font = '20px sans-serif';
  ctx.fillText('Scan with iPhone or Android camera to open your wallet', canvas.width / 2, 1055);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Join QR Code and Shareable Links"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#141D1A] border border-[#D4AF37]/40 shadow-2xl overflow-hidden my-auto">
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#0D1311]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#F5F7F6] tracking-wide">
                {roomCode ? `Join Room ${roomCode}` : 'Share Monopoly Bank & Deeds'}
              </h2>
              <p className="text-xs text-[#98ABA4]">
                Scan QR with phone camera or text a 1-tap join link
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-[#98ABA4] hover:text-white hover:bg-white/10 transition"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Mode selector: General Room Link vs Individual Player Direct Link */}
          {roomCode && players.length > 0 && (
            <div>
              <div className="text-xs uppercase tracking-wider text-[#98ABA4] mb-2 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Choose QR Target (Everyone or Direct Player Wallet)</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setSelectedPlayerId(null)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    selectedPlayerId === null
                      ? 'bg-[#D4AF37] text-[#0D1311] border-[#D4AF37]'
                      : 'bg-[#0D1311] text-[#C9D6D1] border-white/10 hover:border-[#D4AF37]/40'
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
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        selectedPlayerId === p.id
                          ? 'bg-[#D4AF37] text-[#0D1311] border-[#D4AF37]'
                          : 'bg-[#0D1311] text-[#C9D6D1] border-white/10 hover:border-[#D4AF37]/40'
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
          <div className="flex flex-col items-center justify-center rounded-2xl bg-[#0D1311] border border-[#D4AF37]/25 p-5">
            {roomCode && (
              <div className="mb-3 text-center">
                <span className="text-[11px] uppercase tracking-widest text-[#98ABA4] block">
                  {selectedPlayer ? `${selectedPlayer.name}'s Personal Seat` : 'Table Room Code'}
                </span>
                <span className="font-currency text-3xl font-bold tracking-[0.22em] text-[#D4AF37]">
                  {roomCode}
                </span>
              </div>
            )}

            <div className="p-4 bg-white rounded-2xl shadow-lg">
              <QRCodeCanvas
                value={shareUrl}
                size={220}
                level="H"
                bgColor="#FFFFFF"
                fgColor="#0D1311"
              />
            </div>

            <p className="mt-3 text-xs text-center text-[#98ABA4] max-w-xs">
              {selectedPlayer
                ? `Scanning this QR opens ${selectedPlayer.name}'s wallet directly in Room ${roomCode}.`
                : roomCode
                  ? 'Every player scans this QR on their phone to pick or join their wallet.'
                  : 'Scan to open Monopoly Bank & Deeds on any phone or tablet.'}
            </p>
          </div>

          {/* Copyable URL Box */}
          <div className="flex items-center gap-2 rounded-xl bg-[#0D1311] border border-white/10 px-3 py-2.5">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Shareable join URL"
              className="w-full bg-transparent text-xs font-currency text-[#D4AF37] focus:outline-none truncate"
            />
            <button
              onClick={handleCopy}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] hover:bg-[#D4AF37]/25 text-xs font-semibold transition"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={handleNativeShare}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#D4AF37] text-[#0D1311] font-semibold text-sm hover:bg-[#F3D678] transition"
            >
              <Share2 className="w-4 h-4" />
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
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#1A2622] border border-white/15 text-[#F5F7F6] font-semibold text-sm hover:border-[#D4AF37]/50 transition"
            >
              <Download className="w-4 h-4 text-[#D4AF37]" />
              Save QR Card
            </button>
          </div>

          {/* Install PWA Hint */}
          <div className="rounded-xl bg-[#0D1311]/80 border border-white/5 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#98ABA4]">
            <Smartphone className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[#F5F7F6]">Full-Screen Tip:</strong> On iPhone Safari tap{' '}
              <em>Share → Add to Home Screen</em>; on Android Chrome tap <em>⋮ → Install App</em>.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
