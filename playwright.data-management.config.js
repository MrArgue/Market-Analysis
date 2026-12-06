import { defineConfig } from '@playwright/test';
export default defineConfig({testDir:'./e2e',testMatch:'data-management.spec.js',workers:1,timeout:30000,use:{headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{launchOptions:{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}}:{channel:'chrome'})}});
