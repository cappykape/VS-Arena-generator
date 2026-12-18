/**
 * Fighter — data model for a tournament entrant.
 * Holds name, photo data-URL, and simple match statistics.
 */
class Fighter {
  constructor({ id, name, img, wins = 0, byes = 0 } = {}) {
    this.id = id != null ? id : Fighter.uid();
    this.name = name || 'Fighter';
    this.img = img || '';
    this.wins = wins;
    this.byes = byes;
  }

  /** Unique, collision-resistant id. */
  static uid() {
    return 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /** Rehydrate from a plain object (e.g. localStorage). */
  static fromJSON(obj) {
    return new Fighter(obj);
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      img: this.img,
      wins: this.wins,
      byes: this.byes
    };
  }

  get initials() {
    return this.name.slice(0, 2).toUpperCase();
  }
}