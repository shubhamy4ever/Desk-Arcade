import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createHostRoom,
  createReactionEvent,
  hostReduce,
  projectStateForPlayer,
  type HostRoomState,
} from '../engine/hostEngine';
import { GAME_PLUGIN_MAP, GAME_PLUGINS } from '../games/registry';
import type {
  BotDifficulty,
  ClientMessage,
  HostMessage,
  PlayerProfile,
  ReactionEvent,
  RoomPublicView,
  ServerInfo,
  TurnTimerOption,
} from '../types/protocol';
import {
  loadFavoriteGames,
  loadLastRoom,
  loadOrCreateProfile,
  loadPreferences,
  loadRecentGames,
  recordRecentGame,
  saveFavoriteGames,
  saveLastRoom,
  savePreferences,
  saveProfile,
  triggerHaptic,
  type SavedRoomTarget,
  type UserPreferences,
} from './storage';
import { playSound } from '../utils/sound';
import { systemLog } from '../utils/systemLog';
import { useGameStore } from '../store/gameStore';
import { LocalPassAndPlayTransport } from './localPassAndPlayTransport';
import {
  DeskArcadeTransport,
  generateOnlineRoomCode,
  getOnlineRelayUrl,
} from './transport';

export type ConnectionRole = 'none' | 'host' | 'guest';
export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'error' | 'success';
}

export function useDeskArcade() {
  const [profile, setProfileState] = useState<PlayerProfile>(() => loadOrCreateProfile());
  const [prefs, setPrefsState] = useState<UserPreferences>(() => loadPreferences());
  const [lastRoom, setLastRoom] = useState<SavedRoomTarget | null>(() => loadLastRoom());
  const [role, setRole] = useState<ConnectionRole>('none');
  const [isSolo, setIsSolo] = useState(false);
  const [isPassAndPlay, setIsPassAndPlay] = useState(false);
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [favorites, setFavorites] = useState<string[]>(() => loadFavoriteGames());
  const [recents, setRecents] = useState<string[]>(() => loadRecentGames());
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [roomView, setRoomView] = useState<RoomPublicView | null>(null);
  const [syncedPlayerId, setSyncedPlayerId] = useState<string | null>(null);
  const [reactions, setReactions] = useState<ReactionEvent[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [bossKeyActive, setBossKeyActive] = useState(false);

  const hostStateRef = useRef<HostRoomState | null>(null);
  const lastActionAtRef = useRef<number>(0);
  const lastTurnChangedAtRef = useRef<number>(0);
  const lastTurnKeyRef = useRef<string>('');
  const transportRef = useRef<DeskArcadeTransport | null>(null);
  const localTransportRef = useRef<LocalPassAndPlayTransport | null>(null);
  const manualPassPlayerIdRef = useRef<string | null>(null);
  const [manualPassPlayerId, setManualPassPlayerId] = useState<string | null>(null);
  const profileRef = useRef<PlayerProfile>(profile);
  const roleRef = useRef<ConnectionRole>(role);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const pushReaction = useCallback((reaction: ReactionEvent) => {
    setReactions((prev) => [...prev.slice(-12), reaction]);
    setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== reaction.id));
    }, 2400);
  }, []);

  const isPassAndPlayRef = useRef(isPassAndPlay);
  useEffect(() => {
    isPassAndPlayRef.current = isPassAndPlay;
  }, [isPassAndPlay]);

  const broadcastProjectedStates = useCallback((state: HostRoomState) => {
    // 1) Update Host's own projected view locally (or active human player in Pass & Play)
    let viewPlayerId = state.hostPlayerId;
    if (isPassAndPlayRef.current && state.phase === 'playing' && state.activeGame) {
      if (state.activeGame.turnOwnerId) {
        const owner = state.players.find((p) => p.playerId === state.activeGame?.turnOwnerId);
        if (owner && !owner.isBot) {
          viewPlayerId = owner.playerId;
        }
      } else if (manualPassPlayerIdRef.current) {
        const manual = state.players.find(
          (p) => p.playerId === manualPassPlayerIdRef.current && !p.isBot
        );
        if (manual) viewPlayerId = manual.playerId;
      }
    }
    const hostView = projectStateForPlayer(state, viewPlayerId, GAME_PLUGIN_MAP);
    setSyncedPlayerId(viewPlayerId);
    setRoomView(hostView);

    // Keep local in-memory transport seats synced in Pass & Play mode (skip redundant registerSeat on ticks)
    const localTransport = localTransportRef.current;
    if (isPassAndPlayRef.current && localTransport) {
      localTransport.setActivePlayerId(viewPlayerId);
      const isLiveTick = state.activeGame && !state.activeGame.turnOwnerId;
      if (!isLiveTick) {
        for (const p of state.players) {
          const cid = localTransport.registerSeat({
            playerId: p.playerId,
            nickname: p.nickname,
            color: p.color,
            emoji: p.emoji,
            isBot: Boolean(p.isBot),
          });
          localTransport.sendFromHost(cid, {
            type: 'SYNC_STATE',
            room: projectStateForPlayer(state, p.playerId, GAME_PLUGIN_MAP),
            youPlayerId: p.playerId,
          });
        }
      }
    }

    // 2) Send strictly per-player projected state to every connected guest
    const transport = transportRef.current;
    if (!transport) return;
    for (const [connectionId, playerId] of Object.entries(state.connectionToPlayerId)) {
      const guestView = projectStateForPlayer(state, playerId, GAME_PLUGIN_MAP);
      transport.sendFromHost(connectionId, {
        type: 'SYNC_STATE',
        room: guestView,
        youPlayerId: playerId,
      });
    }
  }, []);

  const applyHostAction = useCallback(
    (action: Parameters<typeof hostReduce>[1], notifyConnectionId?: string) => {
      const current = hostStateRef.current;
      if (!current) return false;
      const result = hostReduce(current, action, GAME_PLUGIN_MAP);
      if (result.error) {
        if (notifyConnectionId) {
          transportRef.current?.sendFromHost(notifyConnectionId, {
            type: 'ERROR',
            message: result.error,
          });
        } else {
          pushToast(result.error, 'error');
        }
        return false;
      }
      const prevWinner = current.activeGame?.winnerId ?? null;
      const prevTurn = current.activeGame?.turnOwnerId ?? null;
      const prevLog = current.activeGame?.log;
      const actionObj =
        action.type === 'GAME_ACTION' && action.action && typeof action.action === 'object'
          ? (action.action as { type?: unknown })
          : undefined;
      const isSimTick =
        action.type === 'GAME_ACTION' &&
        typeof actionObj?.type === 'string' &&
        (actionObj.type === 'STEP_SIM' ||
          actionObj.type === 'TICK_SIM' ||
          actionObj.type === 'TICK' ||
          actionObj.type === 'MOVE_MALLET' ||
          actionObj.type === 'MOVE');
      const nowMs = Date.now();
      if (!isSimTick && action.type === 'GAME_ACTION') {
        lastActionAtRef.current = nowMs;
      }
      const nextTurnAfter = result.state.activeGame?.turnOwnerId ?? null;
      const nextGameKey = `${result.state.activeGame?.gameId ?? ''}:${result.state.activeGame?.startedAt ?? 0}:${nextTurnAfter ?? ''}`;
      if (nextGameKey !== lastTurnKeyRef.current) {
        lastTurnKeyRef.current = nextGameKey;
        lastTurnChangedAtRef.current = nowMs;
      }
      hostStateRef.current = result.state;
      broadcastProjectedStates(result.state);

      // Optional opt-in sound & haptics feedback (skip silently on high-freq sim ticks)
      if (result.state.activeGame) {
        const nextWinner = result.state.activeGame.winnerId;
        const nextTurn = result.state.activeGame.turnOwnerId;
        const logs = result.state.activeGame.log;
        if (!prevWinner && nextWinner) {
          const isMe = nextWinner === viewPlayerIdFallback(profileRef.current.playerId, result.state);
          playSound(isMe ? 'winFanfare' : 'loseTone');
          triggerHaptic([40, 60, 40]);
        } else if (logs !== prevLog && logs.length > 0) {
          const newest = logs[logs.length - 1];
          if (newest.tone === 'danger') {
            playSound('explosion');
            triggerHaptic(70);
          } else if (newest.tone === 'warning') {
            playSound('buzzer');
            triggerHaptic(35);
          } else if (newest.tone === 'success') {
            playSound('score');
            triggerHaptic(22);
          } else if (nextTurn !== prevTurn && nextTurn === profileRef.current.playerId) {
            playSound('countdown');
            triggerHaptic(18);
          } else if (nextTurn !== null) {
            playSound('tap');
          }
        }
      }
      return true;
    },
    [broadcastProjectedStates, pushToast]
  );

  function viewPlayerIdFallback(hostId: string, state: HostRoomState): string {
    return isPassAndPlayRef.current && state.activeGame?.turnOwnerId
      ? state.activeGame.turnOwnerId
      : hostId;
  }

  const handleGuestMessageOnHost = useCallback(
    (connectionId: string, msg: ClientMessage) => {
      const current = hostStateRef.current;
      if (!current || !msg || typeof msg !== 'object') return;

      switch (msg.type) {
        case 'JOIN':
          applyHostAction(
            { type: 'PLAYER_JOIN', connectionId, profile: msg.profile },
            connectionId
          );
          break;
        case 'UPDATE_PROFILE': {
          const playerId = current.connectionToPlayerId[connectionId];
          if (playerId) {
            applyHostAction(
              { type: 'PLAYER_UPDATE_PROFILE', playerId, profile: msg.profile },
              connectionId
            );
          }
          break;
        }
        case 'GAME_ACTION': {
          const playerId = current.connectionToPlayerId[connectionId];
          if (playerId) {
            applyHostAction(
              { type: 'GAME_ACTION', playerId, action: msg.action },
              connectionId
            );
          }
          break;
        }
        case 'REACTION': {
          const playerId = current.connectionToPlayerId[connectionId];
          if (playerId) {
            const reaction = createReactionEvent(current, playerId, msg.emoji);
            if (reaction) {
              pushReaction(reaction);
              transportRef.current?.sendFromHost('ALL', { type: 'REACTION', reaction });
            }
          }
          break;
        }
        case 'CHAT': {
          const playerId = current.connectionToPlayerId[connectionId];
          if (playerId) {
            applyHostAction(
              { type: 'SEND_CHAT', playerId, text: msg.text, isPing: msg.isPing },
              connectionId
            );
          }
          break;
        }
        case 'LEAVE': {
          const playerId = current.connectionToPlayerId[connectionId];
          if (playerId) {
            applyHostAction({ type: 'PLAYER_LEAVE', playerId }, connectionId);
          }
          break;
        }
        case 'PING':
          transportRef.current?.sendFromHost(connectionId, { type: 'PONG', ts: msg.ts });
          break;
      }
    },
    [applyHostAction, pushReaction]
  );

  const handleHostMessageOnGuest = useCallback(
    (msg: HostMessage) => {
      if (!msg || typeof msg !== 'object') return;
      switch (msg.type) {
        case 'SYNC_STATE':
          setSyncedPlayerId(msg.youPlayerId);
          setRoomView(msg.room);
          setStatus('connected');
          break;
        case 'REACTION':
          pushReaction(msg.reaction);
          break;
        case 'ERROR':
          pushToast(msg.message, 'error');
          break;
        case 'KICKED':
          pushToast(msg.reason || 'Removed by host.', 'error');
          transportRef.current?.disconnect(false);
          setRole('none');
          setStatus('idle');
          setRoomView(null);
          break;
      }
    },
    [pushReaction, pushToast]
  );

  const ensureTransport = useCallback(() => {
    const callbacks = {
      onOpen: (openRole: 'host' | 'guest') => {
        setStatus('connected');
        if (openRole === 'guest') {
          transportRef.current?.sendToHost({
            type: 'JOIN',
            profile: profileRef.current,
          });
        } else if (hostStateRef.current) {
          broadcastProjectedStates(hostStateRef.current);
        }
      },
      onClose: () => {
        if (roleRef.current !== 'none') {
          setStatus('reconnecting');
        }
      },
      onError: (message: string) => {
        pushToast(message, 'error');
      },
      onServerInfo: (info: ServerInfo) => {
        setServerInfo(info);
      },
      onClientDisconnected: (connectionId: string) => {
        if (roleRef.current === 'host') {
          applyHostAction({ type: 'PLAYER_DISCONNECT', connectionId });
        }
      },
      onMessageFromGuest: (connectionId: string, payload: ClientMessage) => {
        if (roleRef.current === 'host') {
          handleGuestMessageOnHost(connectionId, payload);
        }
      },
      onMessageFromHost: (payload: HostMessage) => {
        if (roleRef.current === 'guest') {
          handleHostMessageOnGuest(payload);
        }
      },
      onHostDisconnected: () => {
        if (roleRef.current === 'guest') {
          setStatus('reconnecting');
          pushToast('Host disconnected. Waiting for host...', 'error');
        }
      },
      onHostReady: () => {
        if (roleRef.current === 'guest') {
          setStatus('connected');
          transportRef.current?.sendToHost({
            type: 'JOIN',
            profile: profileRef.current,
          });
        }
      },
    };

    if (!transportRef.current) {
      transportRef.current = new DeskArcadeTransport(callbacks);
    } else {
      transportRef.current.updateCallbacks(callbacks);
    }
    return transportRef.current;
  }, [
    applyHostAction,
    broadcastProjectedStates,
    handleGuestMessageOnHost,
    handleHostMessageOnGuest,
    pushToast,
  ]);

  // Keep transport callbacks fresh across state updates
  useEffect(() => {
    if (transportRef.current) {
      ensureTransport();
    }
  }, [ensureTransport]);

  // Clean unmount
  useEffect(() => {
    return () => {
      transportRef.current?.disconnect(false);
    };
  }, []);

  const updateProfile = useCallback(
    (patch: Partial<PlayerProfile>) => {
      const next: PlayerProfile = {
        ...profileRef.current,
        ...patch,
      };
      setProfileState(next);
      saveProfile(next);
      if (roleRef.current === 'host' && hostStateRef.current) {
        applyHostAction({
          type: 'PLAYER_UPDATE_PROFILE',
          playerId: next.playerId,
          profile: next,
        });
      } else if (roleRef.current === 'guest') {
        transportRef.current?.sendToHost({
          type: 'UPDATE_PROFILE',
          profile: next,
        });
      }
    },
    [applyHostAction]
  );

  const hostRoom = useCallback(
    async (customProfile?: PlayerProfile) => {
      const activeProfile = customProfile || profileRef.current;
      const normalized: PlayerProfile = {
        ...activeProfile,
        nickname: activeProfile.nickname.trim().slice(0, 18) || 'Host',
      };
      setProfileState(normalized);
      saveProfile(normalized);

      setStatus('connecting');
      setRole('host');
      setIsSolo(false);
      roleRef.current = 'host';

      const initialRoom = createHostRoom(normalized, GAME_PLUGINS, 'chain-reaction');
      hostStateRef.current = initialRoom;
      setRoomView(projectStateForPlayer(initialRoom, normalized.playerId, GAME_PLUGIN_MAP));

      try {
        const transport = ensureTransport();
        const info = await transport.startHost();
        setServerInfo(info);
        setStatus('connected');
        pushToast(
          info.mode === 'android-native'
            ? `Hosting on ${info.primaryIp}:${info.httpPort}`
            : `Dev Relay connected (${info.primaryIp}:${info.httpPort})`,
          'success'
        );
      } catch (err) {
        hostStateRef.current = null;
        setRoomView(null);
        setRole('none');
        roleRef.current = 'none';
        setStatus('idle');
        const message = err instanceof Error ? err.message : 'Failed to start host server.';
        pushToast(message, 'error');
      }
    },
    [ensureTransport, pushToast]
  );

  const joinRoom = useCallback(
    async (host: string, httpPort: number, wsPort?: number, customProfile?: PlayerProfile) => {
      const activeProfile = customProfile || profileRef.current;
      const normalized: PlayerProfile = {
        ...activeProfile,
        nickname: activeProfile.nickname.trim().slice(0, 18) || 'Player',
      };
      setProfileState(normalized);
      saveProfile(normalized);

      setStatus('connecting');
      setRole('guest');
      setIsSolo(false);
      roleRef.current = 'guest';

      try {
        const transport = ensureTransport();
        const resolved = await transport.connectGuest(host, httpPort, wsPort);
        const target: SavedRoomTarget = {
          host: resolved.host,
          httpPort: resolved.httpPort,
          wsPort: resolved.wsPort,
          savedAt: Date.now(),
        };
        saveLastRoom(target);
        setLastRoom(target);
      } catch (err) {
        setRole('none');
        roleRef.current = 'none';
        setStatus('idle');
        const message = err instanceof Error ? err.message : 'Could not join room.';
        pushToast(message, 'error');
      }
    },
    [ensureTransport, pushToast]
  );

  const hostOnlineRoom = useCallback(
    async (customProfile?: PlayerProfile, customRelayUrl?: string) => {
      const relayUrl = (customRelayUrl || getOnlineRelayUrl()).trim();
      if (!relayUrl) {
        pushToast(
          'Online relay not deployed yet. Deploy cloudflare-relay/ and set VITE_ONLINE_RELAY_URL.',
          'error'
        );
        return;
      }
      const activeProfile = customProfile || profileRef.current;
      const normalized: PlayerProfile = {
        ...activeProfile,
        nickname: activeProfile.nickname.trim().slice(0, 18) || 'Player',
      };
      setProfileState(normalized);
      saveProfile(normalized);

      const roomCode = generateOnlineRoomCode();
      setStatus('connecting');
      setRole('host');
      setIsSolo(false);
      roleRef.current = 'host';

      const initialRoom = createHostRoom(normalized, GAME_PLUGINS, 'chain-reaction');
      initialRoom.roomCode = roomCode;
      hostStateRef.current = initialRoom;
      setRoomView(projectStateForPlayer(initialRoom, normalized.playerId, GAME_PLUGIN_MAP));

      try {
        const transport = ensureTransport();
        const info = await transport.startOnlineHost(roomCode, relayUrl);
        setServerInfo(info);
        setStatus('connected');
        pushToast(`Online Room ${roomCode} ready! Share the code or link.`, 'success');
      } catch (err) {
        hostStateRef.current = null;
        setRoomView(null);
        setRole('none');
        roleRef.current = 'none';
        setStatus('idle');
        const message = err instanceof Error ? err.message : 'Could not start online room.';
        pushToast(message, 'error');
      }
    },
    [ensureTransport, pushToast]
  );

  const joinOnlineRoom = useCallback(
    async (roomCode: string, customProfile?: PlayerProfile, customRelayUrl?: string) => {
      const relayUrl = (customRelayUrl || getOnlineRelayUrl()).trim();
      if (!relayUrl) {
        pushToast(
          'Online relay not deployed yet. Deploy cloudflare-relay/ and set VITE_ONLINE_RELAY_URL.',
          'error'
        );
        return;
      }
      const cleanCode = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      if (cleanCode.length < 3) {
        pushToast('Enter a valid 4-letter room code.', 'error');
        return;
      }
      const activeProfile = customProfile || profileRef.current;
      const normalized: PlayerProfile = {
        ...activeProfile,
        nickname: activeProfile.nickname.trim().slice(0, 18) || 'Player',
      };
      setProfileState(normalized);
      saveProfile(normalized);

      setStatus('connecting');
      setRole('guest');
      setIsSolo(false);
      roleRef.current = 'guest';

      try {
        const transport = ensureTransport();
        await transport.connectOnlineGuest(cleanCode, relayUrl);
        pushToast(`Joining room ${cleanCode}…`, 'info');
      } catch (err) {
        setRole('none');
        roleRef.current = 'none';
        setStatus('idle');
        const message = err instanceof Error ? err.message : 'Could not join online room.';
        pushToast(message, 'error');
      }
    },
    [ensureTransport, pushToast]
  );

  const startSoloRoom = useCallback(
    (customProfile?: PlayerProfile) => {
      const activeProfile = customProfile || profileRef.current;
      const normalized: PlayerProfile = {
        ...activeProfile,
        nickname: activeProfile.nickname.trim().slice(0, 18) || 'Player',
      };
      setProfileState(normalized);
      saveProfile(normalized);

      const initialRoom = createHostRoom(normalized, GAME_PLUGINS, 'chain-reaction');
      const withBot = hostReduce(
        initialRoom,
        { type: 'ADD_BOT', requesterPlayerId: normalized.playerId },
        GAME_PLUGIN_MAP
      ).state;

      hostStateRef.current = withBot;
      setServerInfo(null);
      setIsSolo(true);
      setIsPassAndPlay(false);
      isPassAndPlayRef.current = false;
      setRole('host');
      roleRef.current = 'host';
      setStatus('connected');
      setSyncedPlayerId(normalized.playerId);
      setRoomView(projectStateForPlayer(withBot, normalized.playerId, GAME_PLUGIN_MAP));
      pushToast('Solo mode ready — add more bots or press Start!', 'success');
    },
    [pushToast]
  );

  const startPassAndPlayRoom = useCallback(
    (customProfile?: PlayerProfile) => {
      const activeProfile = customProfile || profileRef.current;
      const normalized: PlayerProfile = {
        ...activeProfile,
        nickname: activeProfile.nickname.trim().slice(0, 18) || 'Player 1',
      };
      setProfileState(normalized);
      saveProfile(normalized);

      const initialRoom = createHostRoom(normalized, GAME_PLUGINS, 'chain-reaction');
      const withP2 = hostReduce(
        initialRoom,
        { type: 'ADD_LOCAL_PLAYER', requesterPlayerId: normalized.playerId, nickname: 'Player 2' },
        GAME_PLUGIN_MAP
      ).state;

      hostStateRef.current = withP2;
      manualPassPlayerIdRef.current = normalized.playerId;
      setManualPassPlayerId(normalized.playerId);

      // Pure in-memory transport — zero WebSocket dependency!
      localTransportRef.current?.disconnect();
      const localTransport = new LocalPassAndPlayTransport({
        onMessageFromGuest: (connectionId, payload) => {
          const pid = connectionId.replace(/^local_conn_/, '');
          if (payload.type === 'GAME_ACTION') {
            applyHostAction({ type: 'GAME_ACTION', playerId: pid, action: payload.action });
          } else if (payload.type === 'CHAT') {
            applyHostAction({ type: 'SEND_CHAT', playerId: pid, text: payload.text, isPing: payload.isPing });
          }
        },
        onError: (message) => pushToast(message, 'error'),
      });
      localTransport.start(normalized.playerId);
      localTransport.registerSeat({
        playerId: normalized.playerId,
        nickname: normalized.nickname,
        color: normalized.color,
        emoji: normalized.emoji,
        isBot: false,
      });
      localTransportRef.current = localTransport;

      setServerInfo(null);
      setIsSolo(true);
      setIsPassAndPlay(true);
      isPassAndPlayRef.current = true;
      setRole('host');
      roleRef.current = 'host';
      setStatus('connected');
      setSyncedPlayerId(normalized.playerId);
      setRoomView(projectStateForPlayer(withP2, normalized.playerId, GAME_PLUGIN_MAP));
      pushToast('Pass & Play ready — add friends on this phone!', 'success');
    },
    [applyHostAction, pushToast]
  );

  const leaveRoom = useCallback(async () => {
    if (roleRef.current === 'guest') {
      transportRef.current?.sendToHost({ type: 'LEAVE' });
    }
    const stopNative = roleRef.current === 'host' && !isSolo;
    localTransportRef.current?.disconnect();
    localTransportRef.current = null;
    manualPassPlayerIdRef.current = null;
    setManualPassPlayerId(null);
    await transportRef.current?.disconnect(stopNative);
    hostStateRef.current = null;
    setRole('none');
    setIsSolo(false);
    setIsPassAndPlay(false);
    isPassAndPlayRef.current = false;
    roleRef.current = 'none';
    setStatus('idle');
    setRoomView(null);
    setSyncedPlayerId(null);
    setServerInfo(null);
  }, [isSolo]);

  const selectGame = useCallback(
    (gameId: string) => {
      if (roleRef.current !== 'host') return;
      applyHostAction({
        type: 'SELECT_GAME',
        requesterPlayerId: profileRef.current.playerId,
        gameId,
      });
    },
    [applyHostAction]
  );

  const updateGameConfig = useCallback(
    (gameId: string, config: unknown) => {
      if (roleRef.current !== 'host') return;
      applyHostAction({
        type: 'UPDATE_GAME_CONFIG',
        requesterPlayerId: profileRef.current.playerId,
        gameId,
        config,
      });
    },
    [applyHostAction]
  );

  const kickPlayer = useCallback(
    (targetPlayerId: string) => {
      const current = hostStateRef.current;
      if (roleRef.current !== 'host' || !current) return;
      // Find connectionId before removing
      const targetConnIds = Object.entries(current.connectionToPlayerId)
        .filter(([, pid]) => pid === targetPlayerId)
        .map(([cid]) => cid);
      const ok = applyHostAction({
        type: 'PLAYER_KICK',
        requesterPlayerId: profileRef.current.playerId,
        targetPlayerId,
      });
      if (ok) {
        for (const cid of targetConnIds) {
          transportRef.current?.sendFromHost(cid, {
            type: 'KICKED',
            reason: 'The host removed you from the room.',
          });
        }
      }
    },
    [applyHostAction]
  );

  const startGame = useCallback(() => {
    if (roleRef.current !== 'host') return;
    const selectedId = hostStateRef.current?.selectedGameId;
    const ok = applyHostAction({
      type: 'START_GAME',
      requesterPlayerId: profileRef.current.playerId,
    });
    if (ok && selectedId) {
      setRecents(recordRecentGame(selectedId));
    }
  }, [applyHostAction]);

  const selectPassAndPlayPlayer = useCallback(
    (playerId: string) => {
      if (!isPassAndPlayRef.current || !hostStateRef.current) return;
      const target = hostStateRef.current.players.find((p) => p.playerId === playerId && !p.isBot);
      if (!target) return;
      manualPassPlayerIdRef.current = playerId;
      setManualPassPlayerId(playerId);
      broadcastProjectedStates(hostStateRef.current);
    },
    [broadcastProjectedStates]
  );

  const dispatchGameAction = useCallback(
    (action: unknown) => {
      if (roleRef.current === 'host') {
        if (isPassAndPlayRef.current && hostStateRef.current) {
          let actorId = manualPassPlayerIdRef.current || profileRef.current.playerId;
          const turnOwnerId = hostStateRef.current.activeGame?.turnOwnerId;
          if (turnOwnerId) {
            const owner = hostStateRef.current.players.find((p) => p.playerId === turnOwnerId);
            if (owner && !owner.isBot) actorId = owner.playerId;
          }
          if (localTransportRef.current) {
            localTransportRef.current.dispatchFromPlayer(actorId, {
              type: 'GAME_ACTION',
              action,
            });
            return;
          }
          applyHostAction({ type: 'GAME_ACTION', playerId: actorId, action });
          return;
        }
        applyHostAction({
          type: 'GAME_ACTION',
          playerId: profileRef.current.playerId,
          action,
        });
      } else if (roleRef.current === 'guest') {
        transportRef.current?.sendToHost({
          type: 'GAME_ACTION',
          action,
        });
      }
    },
    [applyHostAction]
  );

  const sendReaction = useCallback(
    (emoji: string) => {
      if (roleRef.current === 'host' && hostStateRef.current) {
        const rx = createReactionEvent(
          hostStateRef.current,
          profileRef.current.playerId,
          emoji
        );
        if (rx) {
          pushReaction(rx);
          transportRef.current?.sendFromHost('ALL', { type: 'REACTION', reaction: rx });
        }
      } else if (roleRef.current === 'guest') {
        transportRef.current?.sendToHost({ type: 'REACTION', emoji });
      }
    },
    [pushReaction]
  );

  const updatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      return next;
    });
  }, []);

  // Global Esc shortcut for Boss Key overlay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBossKeyActive((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Apply reduced motion class on document root
  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', prefs.reducedMotion);
  }, [prefs.reducedMotion]);

  // Sync hot UI state into Zustand store for atomic HUD subscriptions (zero board re-renders on timer/log ticks)
  useEffect(() => {
    useGameStore.getState().setShowFpsMeter(Boolean(prefs.showFpsMeter));
  }, [prefs.showFpsMeter]);

  useEffect(() => {
    const active = roomView?.activeGame;
    const logs = active?.log ?? [];
    useGameStore.getState().syncHotRoomState({
      connectionStatus: status,
      turnPlayerId: active?.turnOwnerId ?? null,
      turnDeadline: active?.turnDeadline ?? null,
      players: roomView?.players ?? [],
      logCount: logs.length,
      chatCount: roomView?.chat.length ?? 0,
      latestLogEntry: logs.length > 0 ? logs[logs.length - 1] : null,
      lastAction: active?.lastAction ?? null,
    });
  }, [
    status,
    roomView?.activeGame?.turnOwnerId,
    roomView?.activeGame?.turnDeadline,
    roomView?.activeGame?.log,
    roomView?.activeGame?.lastAction,
    roomView?.players,
    roomView?.chat.length,
  ]);

  // Keep Screen On (Wake Lock API) when hosting OR during an active match so Android never throttles WebView FPS
  useEffect(() => {
    const shouldLock =
      (prefs.keepScreenOn && role === 'host') ||
      (role !== 'none' && roomView?.phase === 'playing');
    if (!shouldLock) return;
    let wakeLock: { release?: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock) {
      nav.wakeLock
        .request('screen')
        .then((wl) => {
          wakeLock = wl;
        })
        .catch(() => {});
    }
    return () => {
      wakeLock?.release?.().catch(() => {});
    };
  }, [prefs.keepScreenOn, role, roomView?.phase]);

  // Intercept browser/Android back press during an active room
  useEffect(() => {
    if (role === 'none') return;
    window.history.pushState({ deskArcadeRoom: true }, '');
    const onPopState = () => {
      const msg =
        roleRef.current === 'host'
          ? 'Close room for everyone?'
          : 'Leave this room?';
      if (window.confirm(msg)) {
        leaveRoom();
      } else {
        window.history.pushState({ deskArcadeRoom: true }, '');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  // Host turn timer enforcement
  useEffect(() => {
    if (role !== 'host') return;
    const id = setInterval(() => {
      const current = hostStateRef.current;
      if (!current || current.phase !== 'playing' || !current.activeGame) return;
      if (current.activeGame.turnDeadline && Date.now() >= current.activeGame.turnDeadline) {
        applyHostAction({ type: 'TIMER_EXPIRED' });
      }
    }, 500);
    return () => clearInterval(id);
  }, [role, applyHostAction]);

  // Host local AI bot scheduler + animation breathing room + anti-softlock watchdog (>5.5s stall)
  const botDifficulty = roomView?.botDifficulty ?? 'normal';
  const lastBotMoveAtRef = useRef<number>(0);
  const botStallRef = useRef<{ sig: string; since: number } | null>(null);
  useEffect(() => {
    if (role !== 'host') return;

    const PHYSICS_REPLAY_GAMES = new Set(['pen-fight', 'carrom', 'pocket-tanks']);
    const ANIMATION_HEAVY_GAMES = new Set([
      'chain-reaction',
      'bluff',
      'crocodile-chomp',
      'memory-cards',
      'ludo',
      'snakes-ladders',
      'chowka-bara',
      'pool-billiards',
      'jenga',
      'skull-and-roses',
      'exploding-kittens',
      'taco-cat',
    ]);

    const turnDelayFor = (gameId: string): number => {
      if (PHYSICS_REPLAY_GAMES.has(gameId)) return 3000;
      if (ANIMATION_HEAVY_GAMES.has(gameId)) {
        return botDifficulty === 'smart' ? 2000 : botDifficulty === 'chill' ? 3200 : 2600;
      }
      return botDifficulty === 'smart' ? 1600 : botDifficulty === 'chill' ? 2800 : 2200;
    };

    const actionGapFor = (gameId: string): number => {
      if (PHYSICS_REPLAY_GAMES.has(gameId)) return 3000;
      if (ANIMATION_HEAVY_GAMES.has(gameId)) return 1600;
      return botDifficulty === 'smart' ? 1100 : botDifficulty === 'chill' ? 1900 : 1500;
    };

    const id = setInterval(() => {
      const current = hostStateRef.current;
      if (!current || current.phase !== 'playing' || !current.activeGame) {
        botStallRef.current = null;
        return;
      }
      const gameId = current.activeGame.gameId;
      const plugin = GAME_PLUGIN_MAP.get(gameId);
      if (!plugin) return;

      const pickBotMove = (botId: string) => {
        if (plugin.getBotAction) {
          return plugin.getBotAction(current.activeGame!.state, botId, botDifficulty);
        }
        if (plugin.getBotMove) {
          return plugin.getBotMove(current.activeGame!.state, botId);
        }
        return plugin.getAutoMove ? plugin.getAutoMove(current.activeGame!.state, botId) : null;
      };

      const turnOwnerId = plugin.getCurrentTurnPlayerId
        ? plugin.getCurrentTurnPlayerId(current.activeGame.state)
        : null;

      const now = Date.now();
      const sig = `${gameId}:${turnOwnerId ?? 'sim'}:${current.activeGame.log.length}`;
      if (!botStallRef.current || botStallRef.current.sig !== sig) {
        botStallRef.current = { sig, since: now };
      }
      const stalledMs = now - botStallRef.current.since;

      if (turnOwnerId) {
        const player = current.players.find((p) => p.playerId === turnOwnerId);
        if (!player?.isBot) return;

        // Always let the previous player's turn animation/cascade/card-flip play out cleanly!
        const sinceTurnChange = now - lastTurnChangedAtRef.current;
        const sinceLastAction = now - lastActionAtRef.current;
        if (
          sinceTurnChange < turnDelayFor(gameId) ||
          sinceLastAction < actionGapFor(gameId)
        ) {
          return;
        }

        let move = pickBotMove(player.playerId);
        if (!move && stalledMs > 7000 && plugin.getAutoMove) {
          systemLog.warn('bot-watchdog', `${gameId}: bot ${player.nickname} stalled ${Math.round(stalledMs)}ms, using fallback`);
          move = plugin.getAutoMove(current.activeGame.state, player.playerId);
        }
        if (move) {
          lastBotMoveAtRef.current = now;
          const ok = applyHostAction({ type: 'GAME_ACTION', playerId: player.playerId, action: move });
          if (ok) {
            botStallRef.current = null;
          } else if (stalledMs > 7000 && plugin.getAutoMove) {
            const fallback = plugin.getAutoMove(current.activeGame.state, player.playerId);
            if (fallback) {
              systemLog.warn('bot-watchdog', `${gameId}: bot move rejected, dispatching auto fallback`);
              applyHostAction({ type: 'GAME_ACTION', playerId: player.playerId, action: fallback });
              botStallRef.current = null;
            }
          }
        }
        return;
      }

      // Simultaneous / non-turn-based game: let each bot act if it has a pending move
      const isLiveSim =
        plugin.category === 'arcade' ||
        plugin.category === 'physics' ||
        gameId === 'snake-battle' ||
        gameId === 'minesweeper-battle';
      const simPollGap = isLiveSim
        ? botDifficulty === 'smart'
          ? 420
          : botDifficulty === 'chill'
            ? 850
            : 600
        : botDifficulty === 'smart'
          ? 700
          : 1000;
      if (now - lastBotMoveAtRef.current < simPollGap) return;

      const bots = current.players.filter((p) => p.isBot);
      for (const bot of bots) {
        const latest = hostStateRef.current;
        if (!latest || latest.phase !== 'playing' || !latest.activeGame) break;
        const move = plugin.getBotAction
          ? plugin.getBotAction(latest.activeGame.state, bot.playerId, botDifficulty)
          : plugin.getBotMove
            ? plugin.getBotMove(latest.activeGame.state, bot.playerId)
            : plugin.getAutoMove
              ? plugin.getAutoMove(latest.activeGame.state, bot.playerId)
              : null;
        if (move) {
          lastBotMoveAtRef.current = now;
          const ok = applyHostAction({ type: 'GAME_ACTION', playerId: bot.playerId, action: move });
          if (ok) {
            if (!isLiveSim) {
              systemLog.bot(gameId, `${bot.nickname} acted`);
            }
            botStallRef.current = null;
          }
        }
      }
    }, 200);
    return () => clearInterval(id);
  }, [role, botDifficulty, applyHostAction]);

  const setTurnTimer = useCallback(
    (seconds: TurnTimerOption) => {
      if (roleRef.current !== 'host') return;
      applyHostAction({
        type: 'SET_TURN_TIMER',
        requesterPlayerId: profileRef.current.playerId,
        seconds,
      });
    },
    [applyHostAction]
  );

  const addBot = useCallback(() => {
    if (roleRef.current !== 'host') return;
    applyHostAction({
      type: 'ADD_BOT',
      requesterPlayerId: profileRef.current.playerId,
    });
  }, [applyHostAction]);

  const fillWithBots = useCallback(() => {
    if (roleRef.current !== 'host') return;
    const current = hostStateRef.current;
    if (!current) return;
    const plugin = GAME_PLUGIN_MAP.get(current.selectedGameId);
    const needed = Math.max(0, (plugin?.minPlayers ?? 2) - current.players.length);
    for (let i = 0; i < needed; i++) {
      applyHostAction({
        type: 'ADD_BOT',
        requesterPlayerId: profileRef.current.playerId,
      });
    }
  }, [applyHostAction]);

  const removeBot = useCallback(
    (targetPlayerId: string) => {
      if (roleRef.current !== 'host') return;
      applyHostAction({
        type: 'REMOVE_BOT',
        requesterPlayerId: profileRef.current.playerId,
        targetPlayerId,
      });
    },
    [applyHostAction]
  );

  const addLocalPlayer = useCallback(() => {
    if (roleRef.current !== 'host') return;
    applyHostAction({
      type: 'ADD_LOCAL_PLAYER',
      requesterPlayerId: profileRef.current.playerId,
    });
  }, [applyHostAction]);

  const removeLocalPlayer = useCallback(
    (targetPlayerId: string) => {
      if (roleRef.current !== 'host') return;
      applyHostAction({
        type: 'REMOVE_LOCAL_PLAYER',
        requesterPlayerId: profileRef.current.playerId,
        targetPlayerId,
      });
    },
    [applyHostAction]
  );

  const setBotDifficulty = useCallback(
    (difficulty: BotDifficulty) => {
      if (roleRef.current !== 'host') return;
      applyHostAction({
        type: 'SET_BOT_DIFFICULTY',
        requesterPlayerId: profileRef.current.playerId,
        difficulty,
      });
    },
    [applyHostAction]
  );

  const toggleFavorite = useCallback((gameId: string) => {
    setFavorites((prev) => {
      const next = prev.includes(gameId)
        ? prev.filter((id) => id !== gameId)
        : [...prev, gameId];
      saveFavoriteGames(next);
      return next;
    });
  }, []);

  const forceSkipTurn = useCallback((afkOnly = false) => {
    if (roleRef.current !== 'host') return;
    applyHostAction({
      type: 'FORCE_SKIP_TURN',
      requesterPlayerId: profileRef.current.playerId,
      afkOnly,
    });
  }, [applyHostAction]);

  const sendChat = useCallback(
    (text: string, isPing = false) => {
      if (roleRef.current === 'host') {
        applyHostAction({
          type: 'SEND_CHAT',
          playerId: profileRef.current.playerId,
          text,
          isPing,
        });
      } else if (roleRef.current === 'guest') {
        transportRef.current?.sendToHost({ type: 'CHAT', text, isPing });
      }
    },
    [applyHostAction]
  );

  const playAgain = useCallback(() => {
    if (roleRef.current !== 'host') return;
    applyHostAction({
      type: 'PLAY_AGAIN',
      requesterPlayerId: profileRef.current.playerId,
    });
  }, [applyHostAction]);

  const swapTeams = useCallback(() => {
    if (roleRef.current !== 'host') return;
    applyHostAction({
      type: 'SWAP_TEAMS',
      requesterPlayerId: profileRef.current.playerId,
    });
  }, [applyHostAction]);

  const backToLobby = useCallback(() => {
    if (roleRef.current !== 'host') return;
    applyHostAction({
      type: 'BACK_TO_LOBBY',
      requesterPlayerId: profileRef.current.playerId,
    });
  }, [applyHostAction]);

  const fillBotsAndStart = useCallback(() => {
    if (roleRef.current !== 'host') return;
    const current = hostStateRef.current;
    if (!current) return;
    const plugin = GAME_PLUGIN_MAP.get(current.selectedGameId);
    const needed = Math.max(0, (plugin?.minPlayers ?? 2) - current.players.length);
    for (let i = 0; i < needed; i++) {
      applyHostAction({
        type: 'ADD_BOT',
        requesterPlayerId: profileRef.current.playerId,
      });
    }
    applyHostAction({
      type: 'START_GAME',
      requesterPlayerId: profileRef.current.playerId,
    });
    if (plugin) setRecents(recordRecentGame(plugin.id));
  }, [applyHostAction]);

  const startTournament = useCallback(
    (gameIds: string[]) => {
      if (roleRef.current !== 'host') return;
      applyHostAction({
        type: 'START_TOURNAMENT',
        requesterPlayerId: profileRef.current.playerId,
        gameIds,
      });
    },
    [applyHostAction]
  );

  const nextTournamentGame = useCallback(() => {
    if (roleRef.current !== 'host') return;
    applyHostAction({
      type: 'NEXT_TOURNAMENT_GAME',
      requesterPlayerId: profileRef.current.playerId,
    });
  }, [applyHostAction]);

  const endTournament = useCallback(() => {
    if (roleRef.current !== 'host') return;
    applyHostAction({
      type: 'END_TOURNAMENT',
      requesterPlayerId: profileRef.current.playerId,
    });
  }, [applyHostAction]);

  return useMemo(
    () => ({
      profile,
      prefs,
      bossKeyActive,
      setBossKeyActive,
      lastRoom,
      role,
      isSolo,
      isPassAndPlay,
      manualPassPlayerId,
      selectPassAndPlayPlayer,
      favorites,
      recents,
      status,
      serverInfo,
      roomView,
      myPlayerId: syncedPlayerId || profile.playerId,
      reactions,
      toasts,
      isHost: role === 'host',
      updateProfile,
      updatePrefs,
      hostRoom,
      hostOnlineRoom,
      startSoloRoom,
      startPassAndPlayRoom,
      joinRoom,
      joinOnlineRoom,
      leaveRoom,
      selectGame,
      updateGameConfig,
      setTurnTimer,
      setBotDifficulty,
      toggleFavorite,
      addBot,
      fillWithBots,
      fillBotsAndStart,
      startTournament,
      nextTournamentGame,
      endTournament,
      removeBot,
      addLocalPlayer,
      removeLocalPlayer,
      kickPlayer,
      forceSkipTurn,
      startGame,
      dispatchGameAction,
      sendReaction,
      sendChat,
      playAgain,
      swapTeams,
      backToLobby,
      pushToast,
    }),
    [
      profile,
      prefs,
      bossKeyActive,
      lastRoom,
      role,
      isSolo,
      isPassAndPlay,
      manualPassPlayerId,
      selectPassAndPlayPlayer,
      favorites,
      recents,
      status,
      serverInfo,
      roomView,
      syncedPlayerId,
      reactions,
      toasts,
      updateProfile,
      updatePrefs,
      hostRoom,
      hostOnlineRoom,
      startSoloRoom,
      startPassAndPlayRoom,
      joinRoom,
      joinOnlineRoom,
      leaveRoom,
      selectGame,
      updateGameConfig,
      setTurnTimer,
      setBotDifficulty,
      toggleFavorite,
      addBot,
      fillWithBots,
      fillBotsAndStart,
      startTournament,
      nextTournamentGame,
      endTournament,
      removeBot,
      addLocalPlayer,
      removeLocalPlayer,
      kickPlayer,
      forceSkipTurn,
      startGame,
      dispatchGameAction,
      sendReaction,
      sendChat,
      playAgain,
      swapTeams,
      backToLobby,
      pushToast,
    ]
  );
}

