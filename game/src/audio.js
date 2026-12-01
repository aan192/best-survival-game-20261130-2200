/**
 * Audio feedback module for Emberfall.
 *
 * This file provides lightweight synthesized sound effects using the WebAudio API.
 * It intentionally avoids external audio assets to keep the game self-contained
 * and offline-friendly. Each cue maps to a gameplay event (gather, build, eat,
 * hurt, torch, howl, win, lose) and is triggered by the main loop.
 *
 * The implementation is defensive: context creation is lazy, resume/unlock is
 * gesture-aware, unsupported browsers are tolerated, and sound failures are
 * swallowed so audio never interrupts simulation or rendering.
 *
 * Sound design map (event -> feeling):
 * - gather: a short triangle blip that rises in pitch, giving a light "picked it
 *   up" confirmation when wood, stone, or berries are collected.
 * - build: two low triangle thumps, staggered in time, to suggest the weight of
 *   placing logs and stone into a campfire or lean-to.
 * - eat: a brief high sine chirp that slides upward, a small positive cue for
 *   restoring hunger without competing with danger sounds.
 * - torch: a quick bright sine tone that falls in pitch, matching the lantern
 *   wave that startles nearby wolves.
 * - hurt: a harsher sawtooth drop, longer and rougher than the others, so a wolf
 *   hit reads immediately as damage.
 */
export function createAudio() {
  let context = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

    // Small synthesized cue builder. Oscillators are generated on demand instead
  // of loading audio files so the game ships no sound assets, stays tiny, and
  // works fully offline in a static browser build. Each call shapes a short
  // envelope (attack at gainValue, exponential fade to silence) and can slide
  // frequency to make actions feel distinct: rises for pickups, drops for hits.
  function tone(freq, seconds, type, gainValue, slideTo) {
    const ctx = ensure();
    if (!ctx || ctx.state !== 'running') return;
    try {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + seconds);
    } catch {
      // Sound is garnish: a failure here never stops the game.
    }
  }

  return {
    // The browser may start AudioContext suspended until a user gesture; unlock()
    // is called from input/start paths so later cues can play.
    unlock() {
      const ctx = ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    gather() {
      tone(520, 0.09, 'triangle', 0.12, 780);
    },
    build() {
      tone(180, 0.16, 'triangle', 0.16, 90);
      setTimeout(() => tone(140, 0.14, 'triangle', 0.14, 70), 90);
    },
    eat() {
      tone(660, 0.08, 'sine', 0.1, 880);
    },
    hurt() {
      tone(220, 0.25, 'sawtooth', 0.14, 70);
    },
    torch() {
      tone(880, 0.12, 'sine', 0.1, 440);
    },
    howl() {
      tone(620, 1.1, 'sine', 0.07, 240);
    },
    win() {
      // Dawn win: a short ascending C-major arpeggio, brighter and more resolved
      // than the single survival cues, signaling that the night has been cleared.
      [523, 659, 784].forEach((freq, i) => setTimeout(() => tone(freq, 0.22, 'triangle', 0.12), i * 130));
    },
    lose() {
      // Loss: a slow descending sine tone, fading out to leave the defeat quiet.
      tone(330, 0.8, 'sine', 0.1, 110);
    },
  };
}
