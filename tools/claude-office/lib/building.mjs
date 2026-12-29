// Who gets which floor and which room. Assignments are kept so nobody moves between visits.
import path from 'node:path';

/** The project folder a session belongs to; a worktree counts as its main project. */
export function projectFolder(cwd) {
  return String(cwd ?? '')
    .replaceAll('/', '\\')
    .replace(/\\\.claude\\worktrees\\.*$/i, '')
    .replace(/\\+$/, '');
}

export const projectKey = (cwd) => projectFolder(cwd).toLowerCase();
export const projectName = (cwd) => projectFolder(cwd).split('\\').pop() || 'Không rõ dự án';

/**
 * The folder a session was started in. Transcripts note the folder Claude is in now, which moves with `cd`,
 * but they are filed under the starting folder, and a session can only be reopened from there.
 */
export function startFolder(cwd, transcript) {
  const code = (folder) => folder.replace(/[^a-z0-9]/gi, '-').toLowerCase();
  const filed = path.basename(path.dirname(transcript)).toLowerCase();
  for (let dir = cwd; ; dir = path.dirname(dir)) {
    if (code(dir) === filed) return dir;
    if (dir === path.dirname(dir)) return cwd;
  }
}

export class Building {
  /** @param saved {{floors?: Record<string, number>, rooms?: Record<string, number>}} */
  constructor(saved, homeFolder, homeFloor, reserved = []) {
    this.reserved = reserved; // floors no project may take
    this.floors = Object.fromEntries(Object.entries(saved?.floors ?? {}).filter(([, floor]) => !reserved.includes(floor)));
    this.rooms = { ...saved?.rooms };
    this.homeFloor = homeFloor;
    this.floors[projectKey(homeFolder)] ??= homeFloor;
  }

  /** New projects fill the floors just below home first, then go up. */
  floorOf(cwd) {
    const key = projectKey(cwd);
    if (this.floors[key]) return this.floors[key];
    const taken = new Set([...Object.values(this.floors), this.homeFloor, ...this.reserved]);
    let floor = this.homeFloor - 1;
    while (floor >= 1 && taken.has(floor)) floor -= 1;
    if (floor < 1) {
      floor = this.homeFloor + 1;
      while (taken.has(floor)) floor += 1;
    }
    this.floors[key] = floor;
    return floor;
  }

  /** @param sessions {{id: string, floor: number}[]} everyone in the building right now */
  assignRooms(sessions) {
    const present = new Map(sessions.map((s) => [s.id, s.floor]));
    const kept = {};
    const taken = new Set();
    for (const [id, number] of Object.entries(this.rooms)) {
      if (present.get(id) !== Math.floor(number / 100) || taken.has(number)) continue;
      kept[id] = number;
      taken.add(number);
    }
    for (const { id, floor } of sessions) {
      if (kept[id]) continue;
      let number = floor * 100 + 1;
      while (taken.has(number)) number += 1;
      kept[id] = number;
      taken.add(number);
    }
    this.rooms = kept;
    return kept;
  }

  toJSON() { return { floors: this.floors, rooms: this.rooms }; }
}
