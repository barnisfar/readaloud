const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests",
  timeout: 30000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:8080",
    headless: true
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } }
  ],
  webServer: {
    command: "node tests/static-server.js",
    url: "http://localhost:8080",
    reuseExistingServer: !process.env.CI,
    timeout: 30000
  }
});
