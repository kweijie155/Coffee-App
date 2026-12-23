// The brew timer's chimes. K's eyes are on the kettle and the scale then, and an
// iPhone can't vibrate without a finger on the screen, so sound is the only way
// to reach them. Made on the spot, so there is no file to load. It plays over K's
// music, and stays quiet when the phone is on silent.
let audio: AudioContext | undefined;

// An iPhone only allows sound that starts from a tap, so call this in one.
export function wakeSound(): void {
  audio ??= new AudioContext();
  void audio.resume();
}

// Not after the page was loaded again, or a phone call, until the next tap.
export const soundReady = () => audio !== undefined && audio.state !== 'interrupted';

// Two notes going up: the next step. Three: open the valve.
export function chime(notes: 2 | 3): void {
  if (!audio) return;
  [587, 880, 1175].slice(0, notes).forEach((pitch, i) => {
    const at = audio!.currentTime + i * 0.18;
    const tone = new OscillatorNode(audio!, { frequency: pitch });
    const loudness = new GainNode(audio!, { gain: 0 });
    loudness.gain.setValueAtTime(0, at);
    loudness.gain.linearRampToValueAtTime(0.4, at + 0.01);
    loudness.gain.exponentialRampToValueAtTime(0.001, at + 0.9); // rings out like a small bell
    tone.connect(loudness).connect(audio!.destination);
    tone.start(at);
    tone.stop(at + 0.9);
  });
}
