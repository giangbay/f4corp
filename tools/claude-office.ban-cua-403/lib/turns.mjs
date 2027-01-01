/**
 * Two quick messages meant for one conversation must not call two Claudes, and two conversations must never become one.
 * A new conversation is told apart by its ticket: the page draws one each time "Phiên mới" is pressed.
 * @param say {(order: {room?: string, ticket?: string}) => Promise<string>} answers with the room where the conversation goes on
 */
export function inTurn(say) {
  const doors = new Map(); // room or ticket → the message ahead
  return async (order) => {
    const door = order.room ?? order.ticket ?? Symbol('một mình');
    const before = doors.get(door);
    const turn = (async () => {
      const room = await before?.catch(() => undefined);
      return say(room ? { ...order, room } : order);
    })();
    doors.set(door, turn);
    try { return await turn; } finally {
      // A room can close and open again, so only a ticket keeps leading to the same place.
      if (order.room && doors.get(door) === turn) doors.delete(door);
    }
  };
}
