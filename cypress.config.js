require('dotenv').config();
const { defineConfig } = require('cypress');

module.exports = defineConfig({
  requestTimeout: 120000,
  responseTimeout: 120000,
  // Captura en fallas: sirve para los specs del sitio (cypress/e2e/site).
  screenshotOnRunFailure: true,
  e2e: {
    baseUrl: 'https://www.klazify.com',
    env: {
      KLAZIFY_API_KEY: process.env.KLAZIFY_API_KEY,
      KLAZIFY_QA_EMAIL: process.env.KLAZIFY_QA_EMAIL,
      KLAZIFY_QA_PASSWORD: process.env.KLAZIFY_QA_PASSWORD,
      KLAZIFY_RATE_LIMIT_PER_MINUTE: 240,
      KLAZIFY_RATE_LIMIT_WINDOW_MS: 10000
    },
    video: false
  }
});
