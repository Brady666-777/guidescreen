import {defineConfig,devices} from '@playwright/test';

export default defineConfig({
  testDir:'./e2e',
  fullyParallel:true,
  forbidOnly:!!process.env.CI,
  retries:0,
  workers:2,
  timeout:30000,
  outputDir:'test-results/playwright',
  reporter:[['list'],['html',{outputFolder:'playwright-report',open:'never'}]],
  use:{
    trace:'retain-on-failure',
    screenshot:'only-on-failure',
    video:'retain-on-failure',
    ...(process.env.GUIDESCREEN_BROWSER?{launchOptions:{executablePath:process.env.GUIDESCREEN_BROWSER}}:{})
  },
  projects:[{name:'chromium',use:{...devices['Desktop Chrome']}}]
});
