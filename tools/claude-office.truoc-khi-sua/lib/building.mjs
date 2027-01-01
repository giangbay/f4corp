// Who gets which floor and which room. Assignments are kept so nobody moves between visits.

/** The project folder a session belongs to; a worktree counts as its main project. */
export function projectFolder(cwd) {
  return String(cwd ?? '')
    .replaceAll('/', '\\')
    .replace(/\\\.claude\\worktrees\\.*$/i, '')
    .replace(/\\+$/, '');
}

export const projectKey = (cwd) => projectFolder(cwd).toLowerCase();
export const projectName = (cwd) => projectFolder(cwd).split('\\').pop() || 'Không rõ dự án';

export class Building {
  /** @param saved {{floors?: Record<string, number>, rooms?: Record<string, number>}} */
  constructor(saved, homeFolder, homeFloor) {
    this.floors = { ...saved?.floors };
    this.rooms = { ...saved?.rooms };
    this.homeFloor = homeFloor;
    this.floors[projectKey(homeFolder)] ??= homeFloor;
  }

  /** New projects fill the floors just below home first, then go up. */
  floorOf(cwd) {
    const key = projectKey(cwd);
    if (this.floors[key]) return this.floors[key];
    const taken = new Set([...Object.values(this.floors), this.homeFloor]);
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
