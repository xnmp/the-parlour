/**
 * WebAudio-synthesized parlour sounds — no asset files. Every call is a no-op
 * when audio is muted or AudioContext is unavailable. Master toggle persists
 * in localStorage (default ON).
 */
export type SoundName = 'tap' | 'chime' | 'womp' | 'fanfare';
export declare function playSound(name: SoundName): void;
export declare const isSoundEnabled: () => boolean;
export declare function setSoundEnabled(on: boolean): void;
export declare function subscribeSound(cb: (on: boolean) => void): () => void;
//# sourceMappingURL=sound.d.ts.map