/**
 * BracketEngine — pure tournament logic.
 * Handles rounds, pairing, byes for odd counts, winner advancement,
 * undo, and champion detection. No DOM, no audio.
 *
 * Phases:
 *   'idle'     — not started
 *   'ready'    — a round is prepared, waiting for next bout to be drawn
 *   'fight'    — a bout is active (two fighters in `current`)
 *   'won'      — winner chosen, awaiting advance()
 *   'champion' — tournament complete
 */
class BracketEngine {
  constructor() {
    this.fighters = [];
    this.reset();
  }

  reset() {
    this.round = 0;
    this.size = 0;
    this.pool = [];        // shuffled fighters still to play this round
    this.winners = [];     // winners collected this round (incl. bye)
    this.bye = null;
    this.hadBye = new Set();
    this.total = 0;        // number of bouts this round
    this.done = 0;         // bouts completed this round
    this.current = null;   // [fighterA, fighterB]
    this.winnerIndex = null;
    this.phase = 'idle';
    this.champion = null;
    this.history = [];     // snapshots for undo
  }

  /**
   * Start a fresh bracket with the given fighters.
   * Resets per-tournament win/bye counters on the fighter objects.
   */
  start(fighters) {
    this.fighters = fighters.slice();
    this.fighters.forEach(f => { f.wins = 0; f.byes = 0; });
    this.reset();
    this._beginRound(this.fighters.slice());
    return this.phase;
  }

  /* ---------- internal ---------- */

  _shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  _beginRound(list) {
    if (list.length === 0) {
      this.phase = 'idle';
      return;
    }
    if (list.length === 1) {
      this.champion = list[0];
      this.phase = 'champion';
      this.current = null;
      this.winners = [list[0]];
      this.pool = [];
      return;
    }

    this.round++;
    this.size = list.length;

    let arr = this._shuffle(list);
    this.bye = null;

    if (arr.length % 2 === 1) {
      // Prefer a fighter who hasn't had a bye yet.
      let candidates = arr.filter(f => !this.hadBye.has(f.id));
      if (!candidates.length) candidates = arr;
      this.bye = candidates[Math.floor(Math.random() * candidates.length)];
      this.hadBye.add(this.bye.id);
      this.bye.byes = (this.bye.byes || 0) + 1;
      arr = arr.filter(f => f !== this.bye);
    }

    this.pool = arr;
    this.winners = this.bye ? [this.bye] : [];
    this.total = arr.length / 2;
    this.done = 0;
    this.current = null;
    this.winnerIndex = null;
    this.phase = 'ready';
  }

  /* ---------- public API ---------- */

  get roundName() {
    if (this.size === 2) return 'Finals';
    if (this.size <= 4) return 'Semifinals';
    if (this.size <= 8) return 'Quarterfinals';
    return 'Round ' + this.round;
  }

  /** Draw the next bout from the pool. Returns [a, b] or null. */
  drawNext() {
    if (this.phase !== 'ready' || this.pool.length < 2) return null;
    const a = this.pool.pop();
    const b = this.pool.pop();
    this.current = [a, b];
    this.winnerIndex = null;
    this.phase = 'fight';
    return this.current;
  }

  /**
   * Choose the winner of the current bout (0 = left, 1 = right).
   * Pushes an undo snapshot.
   */
  chooseWinner(index) {
    if (this.phase !== 'fight' || !this.current) return null;
    const winner = this.current[index];
    if (!winner) return null;

    this.history.push({
      round: this.round,
      size: this.size,
      pool: this.pool.slice(),
      winners: this.winners.slice(),
      done: this.done,
      current: this.current.slice(),
      bye: this.bye,
      hadBye: new Set(this.hadBye)
    });

    this.winnerIndex = index;
    this.winners.push(winner);
    winner.wins = (winner.wins || 0) + 1;
    this.done++;
    this.phase = 'won';
    return winner;
  }

  get winner() {
    if (this.phase !== 'won' || !this.current) return null;
    return this.current[this.winnerIndex];
  }

  /** Undo the most recent winner selection. */
  undo() {
    if (!this.history.length) return false;
    const h = this.history.pop();
    this.round = h.round;
    this.size = h.size;
    this.pool = h.pool;
    this.winners = h.winners;
    this.done = h.done;
    this.current = h.current;
    this.bye = h.bye;
    this.hadBye = h.hadBye;
    this.winnerIndex = null;
    this.phase = 'fight';
    return true;
  }

  /**
   * Advance the bracket after a winner is chosen.
   * Either prepares the next bout in the same round, starts a new round,
   * or crowns the champion.
   */
  advance() {
    if (this.phase !== 'won') return;

    // More bouts left in this round?
    if (this.pool.length >= 2) {
      this.current = null;
      this.winnerIndex = null;
      this.phase = 'ready';
      return;
    }

    // Round complete — do we have a single winner?
    if (this.winners.length === 1) {
      this.champion = this.winners[0];
      this.phase = 'champion';
      this.current = null;
      return;
    }

    // Otherwise start the next round.
    this._beginRound(this.winners.slice());
  }
}