import { createApp } from '../src/app.js';

// Vercel entry point: the same Express app, exported as one serverless handler.
// maxDuration is set here as well as in vercel.json because the config export is
// what the runtime reads for this handler.
export const config = { maxDuration: 60 };

const app = createApp();

export default app;
