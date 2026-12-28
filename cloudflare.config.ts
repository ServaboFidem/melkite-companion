import { defineConfig } from 'cf/config';

// Static files only: there is no server code.
export default defineConfig({
  accountId: '57fe15c5f542d290d7e441d9493fbef8',
  worker: {
    name: 'melkite-companion',
    compatibilityDate: '2026-12-28',
    domains: ['melkite.deusexlabs.com'],
    workersDev: false,
    previewUrls: false,
  },
});
