import { createApp } from '../src/app.js';

// Vercel entry point: the same Express app, exported as one serverless handler.
const app = createApp();

export default app;
