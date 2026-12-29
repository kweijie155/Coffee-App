import { useEffect, useEffectEvent, useState } from 'react';
import { defaultRules } from '../engine';
import { pumpEar, type Heard } from './pump';

// off: not wanted. asking: the phone asks K. waking: getting to know the room.
export type Ears = 'off' | 'asking' | 'waking' | 'listening' | 'refused' | 'broken';

const LOOKS = 20; // in a second
const WINDOW_S = 0.34; // how much sound it looks at each time

// The microphone, for the shot timer only. Every bit of sound is looked at once (pump.ts)
// and forgotten: nothing is recorded, kept or sent.
export function usePump(wanted: boolean, onHeard: (what: Heard['what'], at: number) => void, onBars: (bars: number[]) => void): Ears {
  const [ears, setEars] = useState<Ears>('off');
  const heard = useEffectEvent(onHeard);
  const show = useEffectEvent(onBars);
  useEffect(() => {
    if (!wanted) return;
    let over = false; // K left while the phone was still asking
    let stop = () => {};
    async function start() {
      setEars('asking');
      // The sound as it is. What a phone does for calls takes a steady hum for noise, and removes it.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const context = new AudioContext();
      const wake = () => void context.resume().catch(() => {}); // an iPhone may want a tap for it, or was in another app
      const node = new AnalyserNode(context, { fftSize: 2 ** Math.round(Math.log2(context.sampleRate * WINDOW_S)) });
      context.createMediaStreamSource(stream).connect(node);
      const ear = pumpEar(context.sampleRate, defaultRules.gear.machine.pump_sound.strokes_per_s);
      const samples = new Float32Array(node.fftSize);
      const id = setInterval(() => {
        if (context.state !== 'running') return;
        node.getFloatTimeDomainData(samples);
        const end = context.currentTime;
        const news = ear.hear(samples, end);
        setEars(ear.ready ? 'listening' : 'waking');
        show(ear.bars);
        if (news) heard(news.what, Date.now() - (end - news.at) * 1000);
      }, 1000 / LOOKS);
      stop = () => {
        clearInterval(id);
        document.removeEventListener('pointerdown', wake);
        document.removeEventListener('visibilitychange', wake);
        for (const track of stream.getTracks()) track.stop();
        void context.close();
      };
      if (over) return stop();
      document.addEventListener('pointerdown', wake);
      document.addEventListener('visibilitychange', wake);
      stream.getTracks()[0]!.addEventListener('ended', () => { stop(); setEars('broken'); });
      wake();
    }
    start().catch((e: unknown) => { if (!over) setEars(e instanceof DOMException && e.name === 'NotAllowedError' ? 'refused' : 'broken'); });
    return () => {
      over = true;
      stop();
      setEars('off');
    };
  }, [wanted]);
  return ears;
}
