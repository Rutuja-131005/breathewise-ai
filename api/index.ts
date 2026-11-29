import type { Request, Response } from 'express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server/app.js';

const { app } = createApp({
  enableVite: false,
  isProduction: true,
});

/**
 * Vercel serverless entrypoint delegating `/api/*` requests to the Express app.
 */
export default function handler(req: IncomingMessage, res: ServerResponse): void {
  app(req as Request, res as Response);
}
