// Who looks after which session, and who is really at the desk there.
const REMEMBERED = 400;

export class Roster {
  /** @param saved {Record<string, {who: string, by: 'hr' | 'you', at?: string}>} */
  constructor(saved = {}) { this.sessions = { ...saved }; }

  /** @returns the person's id, '' when you chose nobody, undefined when nobody has been chosen yet */
  who(session) { return this.sessions[session]?.who; }

  /** The person whose profile Claude last ran with in this session. */
  atDesk(session) { return this.sessions[session]?.at ?? ''; }

  assign(session, who, by) {
    const at = this.sessions[session]?.at;
    delete this.sessions[session]; // the newest go last, so the oldest are forgotten first
    this.sessions[session] = { who, by, ...(at ? { at } : {}) };
    for (const old of Object.keys(this.sessions).slice(0, -REMEMBERED)) delete this.sessions[old];
  }

  sitDown(session, who) {
    if (this.sessions[session]) this.sessions[session].at = who;
  }

  /** People whose profile is gone no longer look after anything; HR finds someone else. */
  dismissMissing(staff) {
    const here = new Set(staff.map((p) => p.id));
    for (const [session, { who }] of Object.entries(this.sessions)) if (who && !here.has(who)) delete this.sessions[session];
  }

  toJSON() { return this.sessions; }
}
