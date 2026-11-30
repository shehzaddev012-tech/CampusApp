import { PermissionsAndroid, Platform } from 'react-native';
import { create } from 'zustand';
import { AudioEncoderAndroidType, AudioSourceAndroidType, OutputFormatAndroidType, createSound } from 'react-native-nitro-sound';

type Sound = ReturnType<typeof createSound>;

// ── playing voice messages ─────────────────────────────────────────────────────
// One message plays at a time (like WhatsApp): starting another stops the first.

interface VoiceState {
  /** The message that is loaded in the player (playing or paused). */
  id: string | null;
  playing: boolean;
  /** Where the player is, and how long the message is (ms). */
  position: number;
  duration: number;
}

export const useVoice = create<VoiceState>(() => ({ id: null, playing: false, position: 0, duration: 0 }));

let player: Sound | null = null;
const getPlayer = (): Sound => {
  if (!player) {
    player = createSound();
  }
  return player;
};

const reset = () => useVoice.setState({ id: null, playing: false, position: 0, duration: 0 });

/** Plays a message, pauses it if it is already playing, or carries on if it was paused. Returns false if it could not play. */
export async function togglePlay(id: string, url: string, knownDuration: number): Promise<boolean> {
  const p = getPlayer();
  const cur = useVoice.getState();
  try {
    if (cur.id === id) {
      if (cur.playing) {
        await p.pausePlayer();
        useVoice.setState({ playing: false });
      } else {
        await p.resumePlayer();
        useVoice.setState({ playing: true });
      }
      return true;
    }
    if (cur.id) {
      await p.stopPlayer().catch(() => undefined);
      p.removePlayBackListener();
      p.removePlaybackEndListener();
    }
    useVoice.setState({ id, playing: true, position: 0, duration: knownDuration });
    p.setSubscriptionDuration(0.1);
    p.addPlayBackListener(e => {
      if (useVoice.getState().id === id) {
        useVoice.setState({ position: e.currentPosition, duration: e.duration > 0 ? e.duration : knownDuration });
      }
    });
    p.addPlaybackEndListener(() => {
      if (useVoice.getState().id === id) {
        p.removePlayBackListener();
        p.removePlaybackEndListener();
        p.stopPlayer().catch(() => undefined);
        reset();
      }
    });
    await p.startPlayer(url);
    return true;
  } catch {
    reset();
    return false;
  }
}

/** Jumps to a point (ms) in the message that is loaded. */
export async function seekVoice(id: string, ms: number): Promise<void> {
  if (useVoice.getState().id !== id) {
    return;
  }
  try {
    await getPlayer().seekToPlayer(Math.max(0, Math.round(ms)));
    useVoice.setState({ position: ms });
  } catch {
    // seeking is a nicety: if the player refuses, it just keeps playing
  }
}

/** Stops whatever is playing (when the chat closes). */
export function stopVoice(): void {
  if (useVoice.getState().id === null) {
    return;
  }
  const p = getPlayer();
  p.removePlayBackListener();
  p.removePlaybackEndListener();
  p.stopPlayer().catch(() => undefined);
  reset();
}

// ── recording ──────────────────────────────────────────────────────────────────

let recorder: Sound | null = null;
let startedAt = 0;

export const MAX_VOICE_MS = 10 * 60_000;
export const MIN_VOICE_MS = 700;

/** Asks for the microphone (Android shows its own dialog the first time). */
export async function askForMicrophone(): Promise<'granted' | 'denied' | 'blocked'> {
  if (Platform.OS !== 'android') {
    return 'granted';
  }
  const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
  return res === PermissionsAndroid.RESULTS.GRANTED ? 'granted' : res === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied';
}

export async function startRecording(): Promise<void> {
  stopVoice();
  recorder = createSound();
  await recorder.startRecorder(
    undefined,
    {
      AudioSourceAndroid: AudioSourceAndroidType.MIC,
      OutputFormatAndroid: OutputFormatAndroidType.MPEG_4,
      AudioEncoderAndroid: AudioEncoderAndroidType.AAC,
      AudioChannels: 1,
      AudioSamplingRate: 22050,
      AudioEncodingBitRate: 48000,
    },
    false,
  );
  startedAt = Date.now();
}

/** Stops and returns the recorded file, or null when nothing usable was recorded. */
export async function finishRecording(): Promise<{ uri: string; durationMs: number } | null> {
  const r = recorder;
  recorder = null;
  if (!r) {
    return null;
  }
  const durationMs = Date.now() - startedAt;
  try {
    const uri = await r.stopRecorder();
    return uri ? { uri, durationMs: Math.min(durationMs, MAX_VOICE_MS) } : null;
  } catch {
    return null;
  }
}

/** Throws the recording away. */
export async function cancelRecording(): Promise<void> {
  const r = recorder;
  recorder = null;
  if (r) {
    await r.stopRecorder().catch(() => undefined);
  }
}
