// Keep build-time constants dependency-free so the normal artifact can erase
// demo/debug branches at bundle time. Save validation lives in normal-save-policy.
// Distribution is chosen at build time, never by a URL or a saved switch.
export const IS_RELEASE=typeof __YORU_RELEASE__!=='undefined'&&__YORU_RELEASE__===true;
export const NORMAL_PROFILE='normal-v1';
export const NORMAL_SAVE_KEY='yoru_aquarium_normal_v1';
export const FIRST_EXPLORATION_MS=30_000;
