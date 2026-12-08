import type { VcmApi } from './shared/types';

declare global {
  interface Window {
    vcmApi: VcmApi;
  }
}

export {};
