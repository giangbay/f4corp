// Runs next to the sound card, not on the page: cuts what the microphone hears into tenths of a second and says how loud each one was.
// Drawing the 3D office can then never make it miss a word.
const PIECE = 1600; // samples, at 16,000 a second

class Mic extends AudioWorkletProcessor {
  #piece = new Int16Array(PIECE);
  #filled = 0;
  #power = 0;
  process([[sound]]) {
    for (const s of sound ?? []) {
      const value = Math.max(-1, Math.min(1, s));
      this.#piece[this.#filled] = value * 32767;
      this.#power += value * value;
      this.#filled += 1;
      if (this.#filled < PIECE) continue;
      this.port.postMessage({ piece: this.#piece, loud: Math.sqrt(this.#power / PIECE) });
      this.#piece = new Int16Array(PIECE);
      this.#filled = 0;
      this.#power = 0;
    }
    return true;
  }
}
registerProcessor('mic', Mic);
