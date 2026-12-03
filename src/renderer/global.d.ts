import type { MonkeApi } from '../shared/types';

declare global {
  interface Window {
    api: MonkeApi;
  }
}

export {};

