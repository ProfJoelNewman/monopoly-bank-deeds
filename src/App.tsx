import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { BankerPortal } from './components/BankerPortal';
import { LandingScreen } from './components/LandingScreen';
import { PlayerPhoneView } from './components/PlayerPhoneView';
import { useMonopolySession } from './store/useMonopolySession';

export const App: React.FC = () => {
  const {
    mode,
    roomCode,
    gameState,
    isDemoMode,
    bankerViewSeatId,
    setBankerViewSeatId,
    claimedPlayerId,
    transportStatus,
    toasts,
    dismissToast,
    lastShortfall,
    clearShortfall,
    dispatchAction,
    createNewBankerGame,
    resumeBankerGame,
    launchDemoMode,
    joinRoomAsPlayer,
    claimPlayerSeat,
    switchPlayerSeatOnPhone,
    exitToHome,
  } = useMonopolySession();

  return (
    <>
      {mode === 'home' && (
        <LandingScreen
          onStartNewBanker={() => createNewBankerGame()}
          onResumeBanker={(code) => resumeBankerGame(code)}
          onJoinAsPlayer={(code) => joinRoomAsPlayer(code)}
          onLaunchDemoMode={launchDemoMode}
        />
      )}

      {mode === 'banker' && gameState && (
        <BankerPortal
          gameState={gameState}
          isDemoMode={isDemoMode}
          bankerViewSeatId={bankerViewSeatId}
          onSelectViewSeat={setBankerViewSeatId}
          transportStatus={transportStatus}
          lastShortfall={lastShortfall}
          onClearShortfall={clearShortfall}
          onDispatch={dispatchAction}
          onStartFreshGame={() => createNewBankerGame()}
          onExit={exitToHome}
        />
      )}

      {mode === 'player' && (
        <PlayerPhoneView
          roomCode={roomCode}
          gameState={gameState}
          activePlayerId={claimedPlayerId}
          transportStatus={transportStatus}
          lastShortfall={lastShortfall}
          onClearShortfall={clearShortfall}
          onClaimSeat={claimPlayerSeat}
          onSwitchSeat={switchPlayerSeatOnPhone}
          onDispatch={dispatchAction}
          onExit={exitToHome}
        />
      )}

      {/* Floating Live Toast Stack */}
      {toasts.length > 0 && (
        <div
          className="fixed top-14 right-3 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-1.5rem)] pointer-events-none"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-xl px-3.5 py-2.5 shadow-xl border flex items-start justify-between gap-2 text-xs backdrop-blur-md ${
                t.tone === 'error'
                  ? 'bg-rose-950/95 border-rose-400/50 text-rose-100'
                  : t.tone === 'success'
                    ? 'bg-[#14231E]/95 border-emerald-400/40 text-[#F5F7F6]'
                    : 'bg-[#141D1A]/95 border-[#D4AF37]/40 text-[#F5F7F6]'
              }`}
            >
              <div className="flex items-start gap-2">
                {t.tone === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                ) : t.tone === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                )}
                <span className="leading-snug">{t.message}</span>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-white/60 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

export default App;
