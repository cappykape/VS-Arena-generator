/**
 * ArenaUI — all DOM rendering, animations and form handling.
 * Emits events via `onXxx` callback properties that app.js wires up.
 * Owns the matchmaking draw animation and the champion screen.
 */
class ArenaUI {
  constructor(sound) {
    this.sound = sound;
    this._animating = false;
    this._toastTimer = null;
    this._pendingImg = null;

    const byId = id => document.getElementById(id);
    this.els = {
      setup: byId('setup'),
      arena: byId('arena'),
      champ: byId('champ'),
      rot: byId('rot'),
      toast: byId('toast'),
      prev: byId('prev'),
      file: byId('file'),
      name: byId('name'),
      add: byId('add'),
      cancel: byId('cancel'),
      done: byId('done'),
      msg: byId('msg'),
      list: byId('list'),
      rnd: byId('rnd'),
      left: byId('left'),
      bye: byId('bye'),
      go: byId('go'),
      edit: byId('edit'),
      L: byId('L'),
      R: byId('R'),
      vs: byId('vs'),
      cimg: byId('cimg'),
      cname: byId('cname'),
      again: byId('again'),
      keep: byId('keep'),
      rotx: byId('rotx'),
      mute: byId('mute'),
      mute2: byId('mute2'),
      drawBanner: document.querySelector('.draw-banner')
    };
  }

  /* ---------- helpers ---------- */

  _wait(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  _esc(s) {
    return String(s).replace(/[&<>"']/g, c => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  setAnimating(v) {
    this._animating = !!v;
  }

  /* ---------- screens / toast ---------- */

  showScreen(name) {
    ['setup', 'arena', 'champ'].forEach(s => {
      this.els[s].classList.toggle('hidden', s !== name);
    });
  }

  toast(msg) {
    const el = this.els.toast;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  /* ---------- setup screen ---------- */

  renderRoster(roster) {
    const list = this.els.list;
    if (!roster.length) {
      list.innerHTML = '<div class="empty">No fighters yet.<br>Add a name and a face to get started.</div>';
    } else {
      list.innerHTML = roster.map(f => `
        <div class="fc" data-id="${this._esc(f.id)}">
          <img src="${f.img}" alt="">
          <span>${this._esc(f.name)}</span>
          <div class="acts">
            <button data-e="${this._esc(f.id)}" aria-label="Edit">✎</button>
            <button class="x" data-d="${this._esc(f.id)}" aria-label="Remove">✕</button>
          </div>
        </div>`).join('');
    }

    const n = roster.length;
    this.els.done.disabled = n < 2;
    this.els.msg.textContent = n < 2
      ? `Add at least 2 fighters to start (${n}/2).`
      : `${n} fighters ready${n % 2 ? ' — odd number, one gets a bye' : ''}.`;
  }

  setForm({ name = '', img = null, editing = false } = {}) {
    this.els.name.value = name;
    this.els.prev.style.backgroundImage = img ? `url(${img})` : '';
    this.els.prev.textContent = img ? '' : '📷';
    this.els.add.textContent = editing ? 'Save changes' : 'Add fighter';
    this.els.cancel.classList.toggle('hidden', !editing);
  }

  setPreview(dataUrl) {
    this.els.prev.style.backgroundImage = dataUrl ? `url(${dataUrl})` : '';
    this.els.prev.textContent = dataUrl ? '' : '📷';
  }

  /** Crop a chosen file to a 420×420 face-centred square data URL. */
  cropImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        const s = Math.min(img.width, img.height);
        const sx = (img.width - s) / 2;
        const sy = (img.height - s) * 0.2;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 420;
        canvas.getContext('2d').drawImage(img, sx, sy, s, s, 0, 0, 420, 420);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not read image'));
      };

      img.src = url;
    });
  }

  /* ---------- arena screen ---------- */

  setWinEnabled(on) {
    document.querySelectorAll('.winbtn').forEach(b => { b.disabled = !on; });
  }

  _paintSlot(el, fighter, state) {
    el.classList.toggle('win', state === 'win');
    el.classList.toggle('lose', state === 'lose');

    const inEl = el.querySelector('.in');
    if (fighter && fighter.img) {
      inEl.style.backgroundImage = `url(${fighter.img})`;
      inEl.textContent = '';
    } else if (fighter) {
      inEl.style.backgroundImage = '';
      inEl.textContent = fighter.initials;
    } else {
      inEl.style.backgroundImage = '';
      inEl.textContent = '?';
    }

    el.querySelector('.plate').textContent =
      fighter ? fighter.name.toUpperCase() : 'TEAM NAME';
  }

  _progressText(engine) {
    if (engine.phase === 'won') {
      return `${engine.done}/${engine.total} done · ${engine.size} in round`;
    }
    let bout = engine.done;
    if (engine.phase === 'fight') bout = engine.done + 1;
    else if (engine.phase === 'ready' && engine.done < engine.total) bout = engine.done + 1;
    bout = Math.min(Math.max(1, bout), engine.total || 1);
    return `Bout ${bout}/${engine.total || 1} · ${engine.size} in round`;
  }

  _goLabel(engine) {
    if (engine.phase === 'won') {
      if (engine.pool.length >= 2) return 'Next Fight';
      if (engine.winners.length === 1) return 'Crown the Champion';
      return 'Next Round';
    }
    if (engine.phase === 'ready') {
      if (engine.round > 1 && engine.done === 0) return 'Start Round';
      if (engine.done === 0) return 'Generate Match';
      return 'Next Bout';
    }
    return 'Generate Match';
  }

  renderArena(engine) {
    const { rnd, left, bye, go, L, R } = this.els;

    rnd.textContent = engine.roundName;
    left.textContent = this._progressText(engine);

    bye.classList.toggle('hidden', !engine.bye);
    if (engine.bye) bye.textContent = 'BYE: ' + engine.bye.name;

    const pair = engine.current;
    const winner = engine.phase === 'won' ? engine.winner : null;

    this._paintSlot(
      L,
      pair ? pair[0] : null,
      winner ? (winner === pair[0] ? 'win' : 'lose') : ''
    );
    this._paintSlot(
      R,
      pair ? pair[1] : null,
      winner ? (winner === pair[1] ? 'win' : 'lose') : ''
    );

    const canWin = engine.phase === 'fight' && !this._animating;
    L.querySelector('.winbtn').disabled = !canWin;
    R.querySelector('.winbtn').disabled = !canWin;

    go.classList.toggle('hidden', engine.phase === 'fight');
    go.textContent = this._goLabel(engine);
  }

  /**
   * Animated matchmaking draw: rapid slot shuffle -> settle on the real
   * pair -> slam-in reveal. Plays shuffleTick, matchFound and vsImpact.
   * Resolves when the animation finishes.
   */
  async playDraw(engine, roster) {
    const pair = engine.current;
    if (!pair) return;

    const [a, b] = pair;
    const arena = this.els.arena;
    const L = this.els.L, R = this.els.R;
    const inL = L.querySelector('.in'), inR = R.querySelector('.in');
    const plateL = L.querySelector('.plate'), plateR = R.querySelector('.plate');

    this._animating = true;
    this.setWinEnabled(false);
    arena.classList.remove('slam');
    arena.classList.add('drawing');
    L.classList.remove('win', 'lose');
    R.classList.remove('win', 'lose');

    const pool = roster.length >= 2 ? roster : pair;
    const ticks = 12;
    const tickMs = 65;

    for (let i = 0; i < ticks; i++) {
      const fa = pool[Math.floor(Math.random() * pool.length)];
      const fb = pool[Math.floor(Math.random() * pool.length)];
      inL.style.backgroundImage = `url(${fa.img})`;
      inR.style.backgroundImage = `url(${fb.img})`;
      plateL.textContent = fa.name.toUpperCase();
      plateR.textContent = fb.name.toUpperCase();
      this.sound.shuffleTick();
      await this._wait(tickMs);
    }

    // Settle on the real pair.
    inL.style.backgroundImage = `url(${a.img})`;
    inR.style.backgroundImage = `url(${b.img})`;
    plateL.textContent = a.name.toUpperCase();
    plateR.textContent = b.name.toUpperCase();
    arena.classList.remove('drawing');
    this.sound.matchFound();

    await this._wait(160);

    // Slam-in reveal.
    arena.classList.add('slam');
    this.sound.vsImpact();

    await this._wait(420);
    arena.classList.remove('slam');
    this._animating = false;
  }

  /* ---------- champion screen ---------- */

  renderChampion(fighter) {
    const el = this.els.cimg;
    if (fighter.img) {
      el.style.backgroundImage = `url(${fighter.img})`;
      el.textContent = '';
    } else {
      el.style.backgroundImage = '';
      el.textContent = fighter.initials;
    }
    this.els.cname.textContent = fighter.name;
    this.showScreen('champ');
  }

  /* ---------- mute ---------- */

  setMuteState(muted) {
    const label = muted ? '🔇' : '🔊';
    if (this.els.mute) this.els.mute.textContent = label;
    if (this.els.mute2) this.els.mute2.textContent = label;
  }

  /* ---------- event wiring ---------- */

  wire() {
    const { els } = this;

    els.rotx.addEventListener('click', () => els.rot.classList.add('off'));

    els.file.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const dataUrl = await this.cropImage(file);
        this._pendingImg = dataUrl;
        this.setPreview(dataUrl);
        if (this.onImagePicked) this.onImagePicked(dataUrl);
      } catch (err) {
        this.toast('Could not read that image. Try a JPG or PNG.');
      }
    });

    els.add.addEventListener('click', () => {
      if (this.onAddFighter) this.onAddFighter();
    });

    els.cancel.addEventListener('click', () => {
      if (this.onCancelEdit) this.onCancelEdit();
    });

    els.name.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') els.add.click();
    });

    els.list.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.d) {
        if (this.onRemoveFighter) this.onRemoveFighter(btn.dataset.d);
      } else if (btn.dataset.e) {
        if (this.onEditFighter) this.onEditFighter(btn.dataset.e);
      }
    });

    els.done.addEventListener('click', () => {
      if (this.onStartTournament) this.onStartTournament();
    });

    els.go.addEventListener('click', () => {
      if (this.onGenerate) this.onGenerate();
    });

    document.querySelectorAll('.winbtn').forEach(b => {
      b.addEventListener('click', () => {
        if (this.onWin) this.onWin(Number(b.dataset.s));
      });
    });

    els.edit.addEventListener('click', () => {
      if (this.onEditRoster) this.onEditRoster();
    });

    els.again.addEventListener('click', () => {
      if (this.onPlayAgain) this.onPlayAgain();
    });

    els.keep.addEventListener('click', () => {
      if (this.onKeepRoster) this.onKeepRoster();
    });

    [els.mute, els.mute2].forEach(b => {
      if (!b) return;
      b.addEventListener('click', () => {
        if (this.onToggleMute) this.onToggleMute();
      });
    });
  }
}