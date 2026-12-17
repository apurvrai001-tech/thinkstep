type Pins = Readonly<{ neon: string; redis: string; exercise: string }>;
export const freshStagingPins: Pins;
export const freshRedisPrefix: string;
export function freshNeonHost(pooled?: boolean, pins?: Pins): string;
export function freshRedisUrl(raw?: string, pins?: Pins): string;
export function assertFreshExercise(id: string, pins?: Pins): void;
export function freshRuntimeUrl(raw?: string): string;
