import { defineConfig } from "@playwright/test";
export default defineConfig({ use: { channel: process.env.CHROME_CHANNEL } });
