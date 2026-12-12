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
          key={claimedPlayerId ?? 'lobby'}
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
          className="fixed top-16 right-3 z-50 flex flex-col gap-2.5 max-w-md w-[calc(100vw-1.5rem)] pointer-events-none"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-2xl px-4 py-3 shadow-2xl border-2 flex items-start justify-between gap-2.5 text-sm font-semibold backdrop-blur-md ${
                t.tone === 'error'
                  ? 'bg-rose-950 border-rose-400 text-rose-100'
                  : t.tone === 'success'
                    ? 'bg-[#122920] border-emerald-400 text-white'
                    : 'bg-[#172E25] border-[#FFD15C] text-white'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {t.tone === 'error' ? (
                  <AlertCircle className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
                ) : t.tone === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-5 h-5 text-[#FFD15C] shrink-0 mt-0.5" />
                )}
                <span className="leading-snug">{t.message}</span>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-white/75 hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

export default App;
