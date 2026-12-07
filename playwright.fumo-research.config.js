import {defineConfig} from '@playwright/test';export default defineConfig({testDir:'./e2e',testMatch:'fumo-research.spec.js',workers:1,timeout:60000,use:{headless:true,channel:'chrome'}});
