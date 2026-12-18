/**
 * app.js — entry point.
 * Owns persistence, the roster form state, the engine + sound + UI instances,
 * and wires all the ArenaUI callbacks together.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'vsarena.roster.v2';

  /* ---------- state ---------- */
  let roster = loadRoster();
  let editingId = null;
  let pendingImg = null;
  let animating = false;

  const sound = new SoundFX();
  const engine = new BracketEngine();
  const ui = new ArenaUI(sound);

  /* ---------- persistence ---------- */

  function loadRoster() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      return JSON.parse(raw).map(Fighter.fromJSON);
    } catch (e) {
      return [];
    }
  }

  function saveRoster() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(roster.map(f => f.toJSON())));
    } catch (e) {
      ui.toast('Storage full — roster won\'t persist');
    }
  }

  /* ---------- form helpers ---------- */

  function resetForm() {
    editingId = null;
    pendingImg = null;
    ui.setForm({ name: '', img: null, editing: false });
    ui.els.file.value = '';
  }

  function refreshRoster() {
    ui.renderRoster(roster);
  }

  function showSetup() {
    ui.showScreen('setup');
    refreshRoster();
    resetForm();
  }

  function showChampion() {
    ui.renderChampion(engine.champion);
    sound.championAnthem();
  }

  function startTournament() {
    sound.unlock();
    engine.start(roster);
    ui.showScreen('arena');
    ui.renderArena(engine);

    if (engine.phase === 'champion') {
      showChampion();
    } else {
      setTimeout(() => {
        ui.toast(
          engine.roundName +
          (engine.bye ? ` — ${engine.bye.name} gets a BYE` : '')
        );
      }, 120);
    }
  }

  /* ---------- UI callbacks ---------- */

  ui.onImagePicked = (dataUrl) => {
    pendingImg = dataUrl;
  };

  ui.onAddFighter = () => {
    const name = ui.els.name.value.trim();

    if (!name) {
      ui.els.msg.textContent = 'Give your fighter a name.';
      ui.els.name.focus();
      return;
    }
    if (!pendingImg) {
      ui.els.msg.textContent = 'Pick a face photo first.';
      return;
    }

    if (editingId) {
      const f = roster.find(r => r.id === editingId);
      if (f) { f.name = name; f.img = pendingImg; }
    } else {
      roster.push(new Fighter({ name, img: pendingImg }));
    }

    saveRoster();
    resetForm();
    refreshRoster();
    ui.els.name.focus();
  };

  ui.onCancelEdit = () => {
    resetForm();
    refreshRoster();
  };

  ui.onEditFighter = (id) => {
    const f = roster.find(r => String(r.id) === String(id));
    if (!f) return;

    editingId = f.id;
    pendingImg = f.img;
    ui.setForm({ name: f.name, img: f.img, editing: true });
    ui.els.file.value = '';
    ui.els.name.focus();
  };

  ui.onRemoveFighter = (id) => {
    roster = roster.filter(r => String(r.id) !== String(id));
    saveRoster();
    if (editingId && String(editingId) === String(id)) resetForm();
    refreshRoster();
  };

  ui.onStartTournament = () => {
    if (roster.length < 2) {
      ui.toast('Need at least 2 fighters');
      return;
    }
    startTournament();
  };

  ui.onGenerate = async () => {
    if (animating) return;
    sound.unlock();

    if (engine.phase === 'won') {
      engine.advance();
    }

    if (engine.phase === 'champion') {
      showChampion();
      return;
    }

    if (engine.phase === 'ready' && !engine.current) {
      const bout = engine.drawNext();
      if (!bout) return;

      animating = true;
      ui.setAnimating(true);
      ui.setWinEnabled(false);
      ui.renderArena(engine);

      await ui.playDraw(engine, roster);

      animating = false;
      ui.setAnimating(false);
      ui.renderArena(engine);
    }
  };

  ui.onWin = (index) => {
    if (engine.phase !== 'fight' || animating) return;

    const winner = engine.chooseWinner(index);
    if (!winner) return;

    sound.unlock();
    sound.victoryFanfare();

    const roundComplete = engine.done >= engine.total;
    if (roundComplete && engine.winners.length > 1) {
      setTimeout(() => sound.roundClear(), 900);
    }

    ui.renderArena(engine);
  };

  ui.onEditRoster = () => {
    const fresh = !engine.current && engine.round <= 1 && engine.done === 0;
    if (!fresh && !confirm('Leaving resets the current bracket. Continue?')) return;
    engine.reset();
    showSetup();
  };

  ui.onPlayAgain = () => {
    startTournament();
  };

  ui.onKeepRoster = () => {
    engine.reset();
    showSetup();
  };

  ui.onToggleMute = () => {
    const muted = sound.toggleMute();
    ui.setMuteState(muted);
  };

  /* ---------- boot ---------- */

  // Unlock audio on the first user gesture (mobile autoplay policy).
  document.addEventListener('pointerdown', () => sound.unlock());
  document.addEventListener('touchstart', () => sound.unlock(), { passive: true });
  document.addEventListener('keydown', () => sound.unlock());

  ui.setMuteState(sound.muted);
  ui.wire();
  refreshRoster();
  resetForm();
  ui.showScreen('setup');

  // Handy for debugging in the console.
  window.__vsarena = {
    engine, sound, ui,
    get roster() { return roster; }
  };
})();