import React, { useEffect, useState } from 'react';
import { playTestSound } from './audio/sfxEngine';
import { BossKeyOverlay } from './components/BossKeyOverlay';
import { FpsMeter } from './components/FpsMeter';
import { GameShell } from './components/GameShell';
import { HomeScreen } from './components/HomeScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { ToastBanner } from './components/ToastBanner';
import { VictoryScreen } from './components/VictoryScreen';
import { useDeskArcade } from './network/useDeskArcade';

export const App: React.FC = () => {
  const arcade = useDeskArcade();
  const [showVictoryModal, setShowVictoryModal] = useState(false);

  const phase = arcade.roomView?.phase;
  useEffect(() => {
    // Whenever a match ends, ALWAYS keep the final board visible first so players see the last move!
    if (phase !== 'victory') {
      setShowVictoryModal(false);
    } else {
      setShowVictoryModal(false);
    }
  }, [phase, arcade.roomView?.activeGame?.startedAt]);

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
          onHostOnline={arcade.hostOnlineRoom}
          onSolo={arcade.startSoloRoom}
          onPassAndPlay={arcade.startPassAndPlayRoom}
          onJoin={arcade.joinRoom}
          onJoinOnline={arcade.joinOnlineRoom}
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
          prefs={arcade.prefs}
          onUpdatePrefs={arcade.updatePrefs}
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
          onFillBotsAndStart={arcade.fillBotsAndStart}
          onStartTournament={arcade.startTournament}
          onRemoveBot={arcade.removeBot}
          onAddLocalPlayer={arcade.addLocalPlayer}
          onRemoveLocalPlayer={arcade.removeLocalPlayer}
          onKickPlayer={arcade.kickPlayer}
          onStartGame={arcade.startGame}
          onLeave={arcade.leaveRoom}
        />
      );
    }

    if (arcade.roomView.phase === 'playing' || (arcade.roomView.phase === 'victory' && !showVictoryModal)) {
      return (
        <GameShell
          room={arcade.roomView}
          myPlayerId={arcade.myPlayerId}
          isHost={arcade.isHost}
          isPassAndPlay={arcade.isPassAndPlay}
          onSelectPassPlayPlayer={arcade.selectPassAndPlayPlayer}
          isMatchOver={arcade.roomView.phase === 'victory'}
          soundEnabled={arcade.prefs.soundEnabled}
          soundVolume={arcade.prefs.soundVolume ?? 0.7}
          serverIp={
            arcade.serverInfo
              ? `${arcade.serverInfo.primaryIp}:${arcade.serverInfo.httpPort}`
              : arcade.isPassAndPlay
                ? 'Pass & Play (local)'
                : arcade.isSolo
                  ? 'Solo (local)'
                  : undefined
          }
          onToggleSound={() => {
            const next = !arcade.prefs.soundEnabled;
            arcade.updatePrefs({ soundEnabled: next });
            if (next) playTestSound();
          }}
          onChangeSoundVolume={(soundVolume) => arcade.updatePrefs({ soundVolume })}
          reactions={arcade.reactions}
          onDispatchAction={arcade.dispatchGameAction}
          onSendReaction={arcade.sendReaction}
          onSendChat={arcade.sendChat}
          onForceSkip={arcade.forceSkipTurn}
          onToggleBossKey={() => arcade.setBossKeyActive((v) => !v)}
          onShowResults={() => setShowVictoryModal(true)}
          onPlayAgain={arcade.playAgain}
          onNextTournamentGame={arcade.nextTournamentGame}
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
        onViewBoard={() => setShowVictoryModal(false)}
        onPlayAgain={arcade.playAgain}
        onSwapTeams={arcade.swapTeams}
        onNextTournamentGame={arcade.nextTournamentGame}
        onEndTournament={arcade.endTournament}
        onBackToLobby={arcade.backToLobby}
        onSendReaction={arcade.sendReaction}
      />
    );
  };

  // Keep sceneKey identical between 'playing' and 'victory' board preview so final animations NEVER cut off!
  const sceneKey = !arcade.roomView || arcade.role === 'none'
    ? 'home'
    : arcade.roomView.phase === 'playing' || (arcade.roomView.phase === 'victory' && !showVictoryModal)
      ? `playing_${arcade.roomView.activeGame?.gameId ?? 'none'}`
      : arcade.roomView.phase;

  return (
    <div className="min-h-full w-full bg-[#1A1B26] text-[#F3F4F8] flex flex-col overflow-x-hidden">
      <BossKeyOverlay
        active={arcade.bossKeyActive}
        onDismiss={() => arcade.setBossKeyActive(false)}
      />
      <ToastBanner toasts={arcade.toasts} />
      <FpsMeter />
      {arcade.status === 'reconnecting' && arcade.role !== 'none' && (
        <div className="fixed bottom-3 inset-x-0 z-40 flex justify-center px-3 pointer-events-none animate-toast-in">
          <div className="rounded-full bg-[#0E121B]/95 border border-amber-400/50 px-3.5 py-1 text-xs font-bold text-amber-200">
            Reconnecting…
          </div>
        </div>
      )}
      <div key={sceneKey} className="animate-scene-in flex-1 flex flex-col min-h-full">
        {renderContent()}
      </div>
    </div>
  );
};

export default App;
