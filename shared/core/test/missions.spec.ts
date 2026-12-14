import { describe, expect, it } from 'vitest';
import {
  allMissionsDone,
  countMission,
  MISSION_REWARD,
  MISSIONS,
  MISSIONS_PER_DAY,
  missionPresent,
  pickMissions,
  replaceSocialMissions,
} from '../src/index.js';

describe('daily missions', () => {
  it('picks three missions about different things, the same for the same seed', () => {
    for (let day = 0; day < 50; day++) {
      const picked = pickMissions(`player:${day}`, 'adult');
      expect(picked).toHaveLength(MISSIONS_PER_DAY);
      expect(new Set(picked.map((id) => MISSIONS[id].signal)).size).toBe(MISSIONS_PER_DAY);
      expect(pickMissions(`player:${day}`, 'adult')).toEqual(picked);
    }
  });

  it('only asks a baby what a baby can do', () => {
    for (let day = 0; day < 100; day++) {
      for (const id of pickMissions(`p:${day}`, 'baby')) {
        expect(['train_tricks', 'go_walk', 'two_walks', 'pet_job']).not.toContain(id);
      }
    }
  });

  it('counts signals up to the target and reports a mission once, when it is done', () => {
    let missions = [
      { id: 'play_games' as const, progress: 0 },
      { id: 'grant_wish' as const, progress: 0 },
    ];
    let step = countMission(missions, 'play');
    expect(step.completed).toEqual([]);
    step = countMission(step.missions, 'play');
    expect(step.completed).toEqual(['play_games']);
    missions = step.missions as typeof missions;
    step = countMission(missions, 'play');
    expect(step.completed).toEqual([]);
    expect(step.missions[0]!.progress).toBe(2);
    expect(allMissionsDone(step.missions)).toBe(false);
    expect(allMissionsDone(countMission(step.missions, 'wish').missions)).toBe(true);
  });

  it('opens a present from the list', () => {
    expect(missionPresent(0)).toBe(MISSION_REWARD.presents[0]);
    expect(missionPresent(0.9999)).toBe(MISSION_REWARD.presents.at(-1));
  });

  it('picks no visit or gift when there is nobody to visit', () => {
    for (let day = 0; day < 200; day++) {
      for (const stage of ['baby', 'child', 'teen', 'adult'] as const) {
        const picked = pickMissions(`solo:${day}`, stage, false);
        expect(picked).toHaveLength(MISSIONS_PER_DAY);
        for (const id of picked) expect(['visit', 'gift']).not.toContain(MISSIONS[id].signal);
      }
    }
  });

  it('replaces the social missions left undone, and only those', () => {
    for (let day = 0; day < 100; day++) {
      const missions = [
        { id: 'visit_friend' as const, progress: 0 },
        { id: 'friend_gift' as const, progress: 1 },
        { id: 'play_games' as const, progress: 1 },
      ];
      const out = replaceSocialMissions(missions, `p:${day}`, 'adult');
      // The gift was done: it stays. The visit became something else, about a new thing.
      expect(out[1]).toEqual(missions[1]);
      expect(out[2]).toEqual(missions[2]);
      expect(['visit', 'gift']).not.toContain(MISSIONS[out[0]!.id].signal);
      expect(out[0]!.progress).toBe(0);
      expect(new Set(out.map((m) => MISSIONS[m.id].signal)).size).toBe(3);
      expect(replaceSocialMissions(missions, `p:${day}`, 'adult')).toEqual(out);
    }
  });

  it('leaves the missions alone when none is a pending social one', () => {
    const missions = [
      { id: 'visit_friend' as const, progress: 1 },
      { id: 'play_games' as const, progress: 0 },
    ];
    expect(replaceSocialMissions(missions, 'x', 'adult')).toBe(missions);
  });

  it('replaces by what a baby can do', () => {
    for (let day = 0; day < 100; day++) {
      const [out] = replaceSocialMissions([{ id: 'friend_gift', progress: 0 }], `b:${day}`, 'baby');
      expect(['train_tricks', 'go_walk', 'two_walks', 'pet_job']).not.toContain(out!.id);
    }
  });
});
