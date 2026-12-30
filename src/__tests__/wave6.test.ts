import { describe, expect, it } from 'vitest';
import type { RoomPlayer } from '../types/protocol';
import { createInitialRmcsState, projectRmcs, reduceRmcs } from '../games/raja-mantri/logic';
import { createInitialUndercoverState, projectUndercover, reduceUndercover } from '../games/silent-undercover/logic';
import { createInitialMafiaState, projectMafia, reduceMafia } from '../games/hostel-mafia/logic';
import { createInitialMemeState, reduceMeme } from '../games/meme-clash/logic';
import { createInitialAtlasState, reduceAtlas } from '../games/atlas/logic';
import { createInitialChorPoliceState, projectChorPolice, reduceChorPolice } from '../games/chor-police/logic';

function makePlayers(n: number): RoomPlayer[] {
  return Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `P${i + 1}`,
    color: ['#22D3EE', '#F43F5E', '#A3E635', '#FBBF24', '#A855F7'][i % 5],
    emoji: '🕵️',
    seat: i,
    isHost: i === 0,
    isConnected: true,
    lastSeenAt: 0,
  }));
}

describe('Wave 6 Hidden Role & Party Engine (#33-#38)', () => {
  it('#33 Raja Mantri: hides Chor chit from Mantri and swaps points on wrong guess', () => {
    let s = createInitialRmcsState(makePlayers(4));
    const rajaId = Object.keys(s.roles).find((id) => s.roles[id] === 'Raja')!;
    const mantriId = Object.keys(s.roles).find((id) => s.roles[id] === 'Mantri')!;
    const sipahiId = Object.keys(s.roles).find((id) => s.roles[id] === 'Sipahi')!;
    const chorId = Object.keys(s.roles).find((id) => s.roles[id] === 'Chor')!;

    s = reduceRmcs(s, { type: 'RAJA_REVEAL' }, rajaId).state;
    expect(projectRmcs(s, mantriId).revealedRoles[chorId]).toBeUndefined();

    // Wrong guess (taps Sipahi) -> Mantri gets 0, Chor gets 800
    s = reduceRmcs(s, { type: 'MANTRI_GUESS', targetPlayerId: sipahiId }, mantriId).state;
    expect(s.players.find((p) => p.id === mantriId)?.score).toBe(0);
    expect(s.players.find((p) => p.id === chorId)?.score).toBe(800);
  });

  it('#34 Silent Undercover: strips secret roles in projectForPlayer', () => {
    let s = createInitialUndercoverState(makePlayers(4));
    const pub = projectUndercover(s, 'p1');
    expect(pub.myRole).toBeNull();
    expect(pub.myWord).toBeTruthy();
    const res = reduceUndercover(s, { type: 'SUBMIT_CLUE', word: 'coffee' }, 'p1');
    expect(res.error).toBeUndefined();
  });

  it('#35 Hostel Mafia: hides other players roles and resolves night save', () => {
    let s = createInitialMafiaState(makePlayers(4));
    const mafia = s.players.find((p) => p.role === 'mafia')!;
    const doctor = s.players.find((p) => p.role === 'doctor')!;
    const detective = s.players.find((p) => p.role === 'detective')!;
    const villager = s.players.find((p) => p.role === 'villager')!;

    expect(projectMafia(s, villager.id).players.find((p) => p.id === mafia.id)?.role).toBeNull();

    s = reduceMafia(s, { type: 'NIGHT_ACT', targetPlayerId: villager.id }, mafia.id).state;
    s = reduceMafia(s, { type: 'NIGHT_ACT', targetPlayerId: villager.id }, doctor.id).state;
    s = reduceMafia(s, { type: 'NIGHT_ACT', targetPlayerId: mafia.id }, detective.id).state;
    // Doctor saved the villager!
    expect(s.players.find((p) => p.id === villager.id)?.alive).toBe(true);
    expect(projectMafia(s, detective.id).detectiveResult).toMatch(/MAFIA/);
    expect(projectMafia(s, villager.id).detectiveResult).toBeNull();
  });

  it('#36 Meme Clash: rejects self-votes', () => {
    let s = createInitialMemeState(makePlayers(3));
    s = reduceMeme(s, { type: 'SUBMIT', text: 'A' }, 'p1').state;
    s = reduceMeme(s, { type: 'SUBMIT', text: 'B' }, 'p2').state;
    s = reduceMeme(s, { type: 'SUBMIT', text: 'C' }, 'p3').state;
    expect(s.phase).toBe('vote');
    expect(reduceMeme(s, { type: 'VOTE', authorId: 'p1' }, 'p1').error).toMatch(/self-voting/i);
  });

  it('#37 Atlas: chains valid offline places by last letter', () => {
    let s = createInitialAtlasState(makePlayers(2), { mode: 'bomb' });
    s = reduceAtlas(s, { type: 'SUBMIT', place: 'India' }, 'p1').state;
    expect(s.requiredLetter).toBe('A');
    expect(reduceAtlas(s, { type: 'SUBMIT', place: 'India' }, 'p2').error).toMatch(/start with "A"/i);
    s = reduceAtlas(s, { type: 'SUBMIT', place: 'Agra' }, 'p2').state;
    expect(s.usedPlaces).toEqual(['india', 'agra']);
  });

  it('#38 Chor-Police: hides Chor node from Police in projectForPlayer', () => {
    let s = createInitialChorPoliceState(makePlayers(3));
    const policeView = projectChorPolice(s, 'p2');
    expect(policeView.players.find((p) => p.role === 'chor')?.node).toBeNull();
    const chorView = projectChorPolice(s, 'p1');
    expect(chorView.players.find((p) => p.role === 'chor')?.node).toBe(5);
    const res = reduceChorPolice(s, { type: 'MOVE', toNode: 4, kind: 'taxi' }, 'p1');
    expect(res.error).toBeUndefined();
  });
});

