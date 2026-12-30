import React from 'react';
import { BossKeyOverlay } from './components/BossKeyOverlay';
import { GameShell } from './components/GameShell';
import { HomeScreen } from './components/HomeScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { ToastBanner } from './components/ToastBanner';
import { VictoryScreen } from './components/VictoryScreen';
import { useDeskArcade } from './network/useDeskArcade';

export const App: React.FC = () => {
  const arcade = useDeskArcade();

  const renderContent = () => {
    if (!arcade.roomView || arcade.role === 'none') {
      return (
        <HomeScreen
          profile={arcade.profile}
          prefs={arcade.prefs}
          lastRoom={arcade.lastRoom}
          isBusy={arcade.status === 'connecting'}
          onUpdateProfile={arcade.updateProfile}
          onUpdatePrefs={arcade.updatePrefs}
          onHost={arcade.hostRoom}
          onSolo={arcade.startSoloRoom}
          onPassAndPlay={arcade.startPassAndPlayRoom}
          onJoin={arcade.joinRoom}
          onInvalidAddress={(msg) => arcade.pushToast(msg, 'error')}
        />
      );
    }

    if (arcade.roomView.phase === 'lobby') {
      return (
        <LobbyScreen
          room={arcade.roomView}
          myPlayerId={arcade.myPlayerId}
          isHost={arcade.isHost}
          isSolo={arcade.isSolo}
          isPassAndPlay={arcade.isPassAndPlay}
          favorites={arcade.favorites}
          recents={arcade.recents}
          serverInfo={arcade.serverInfo}
          keepScreenOn={arcade.prefs.keepScreenOn}
          onToggleKeepScreenOn={() =>
            arcade.updatePrefs({ keepScreenOn: !arcade.prefs.keepScreenOn })
          }
          onSelectGame={arcade.selectGame}
          onToggleFavorite={arcade.toggleFavorite}
          onUpdateConfig={arcade.updateGameConfig}
          onSetTurnTimer={arcade.setTurnTimer}
          onSetBotDifficulty={arcade.setBotDifficulty}
          onAddBot={arcade.addBot}
          onFillBots={arcade.fillWithBots}
          onRemoveBot={arcade.removeBot}
          onAddLocalPlayer={arcade.addLocalPlayer}
          onRemoveLocalPlayer={arcade.removeLocalPlayer}
          onKickPlayer={arcade.kickPlayer}
          onStartGame={arcade.startGame}
          onLeave={arcade.leaveRoom}
        />
      );
    }

    if (arcade.roomView.phase === 'playing') {
      return (
        <GameShell
          room={arcade.roomView}
          myPlayerId={arcade.myPlayerId}
          isHost={arcade.isHost}
          isPassAndPlay={arcade.isPassAndPlay}
          soundEnabled={arcade.prefs.soundEnabled}
          onToggleSound={() =>
            arcade.updatePrefs({ soundEnabled: !arcade.prefs.soundEnabled })
          }
          reactions={arcade.reactions}
          onDispatchAction={arcade.dispatchGameAction}
          onSendReaction={arcade.sendReaction}
          onSendChat={arcade.sendChat}
          onForceSkip={arcade.forceSkipTurn}
          onToggleBossKey={() => arcade.setBossKeyActive((v) => !v)}
          onBackToLobby={arcade.backToLobby}
          onLeave={arcade.leaveRoom}
        />
      );
    }

    return (
      <VictoryScreen
        room={arcade.roomView}
        myPlayerId={arcade.myPlayerId}
        isHost={arcade.isHost}
        reactions={arcade.reactions}
        onPlayAgain={arcade.playAgain}
        onBackToLobby={arcade.backToLobby}
        onSendReaction={arcade.sendReaction}
      />
    );
  };

  return (
    <div className="min-h-full w-full bg-[#0B0E14] text-slate-100">
      <BossKeyOverlay
        active={arcade.bossKeyActive}
        onDismiss={() => arcade.setBossKeyActive(false)}
      />
      <ToastBanner toasts={arcade.toasts} />
      {arcade.status === 'reconnecting' && arcade.role !== 'none' && (
        <div className="fixed bottom-3 inset-x-0 z-50 flex justify-center px-3 pointer-events-none">
          <div className="rounded-full bg-amber-500/20 border border-amber-400/50 px-3.5 py-1 text-xs font-bold text-amber-200 backdrop-blur-md">
            Reconnecting to LAN room...
          </div>
        </div>
      )}
      {renderContent()}
    </div>
  );
};

export default App;
