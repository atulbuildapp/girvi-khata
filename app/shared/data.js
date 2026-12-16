import { firebaseConfig } from './config.js';

export * from './util.js';

export const DEMO = !firebaseConfig.apiKey;

export const api = (
  await import(DEMO ? './data-demo.js' : './data-firebase.js')
).default;