import type { IncomingMessage, ServerResponse } from 'http';
import { evaluateSpeakingFeedback } from '../../server/aiFeedback.js';

interface ApiRequest extends IncomingMessage {
  method?: string;
  body?: unknown;
}

interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (data: unknown) => void;
}

function sendJson(res: ApiResponse, statusCode: number, data: unknown): void {
  if (typeof res.status === 'function') {
    const target = res.status(statusCode);
    if (typeof target?.json === 'function') {
      target.json(data);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

async function parseJsonBody(req: ApiRequest): Promise<Record<string, unknown>> {
  const raw = req.body;
  if (raw !== undefined && raw !== null) {
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return {};
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    }
    if (Buffer.isBuffer(raw)) {
      const trimmed = raw.toString('utf8').trim();
      if (!trimmed) return {};
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    }
    if (typeof raw === 'object') {
      return raw as Record<string, unknown>;
    }
    return {};
  }

  // Fallback for runtimes where req.body is not pre-populated
  if (req.readableEnded) {
    return {};
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  const parsed = JSON.parse(text);
  return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  try {
    const body = await parseJsonBody(req);
    const result = await evaluateSpeakingFeedback({
      missionId: body.missionId,
      transcript: body.transcript,
      failureCount: body.failureCount,
    });
    sendJson(res, 200, result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid request';
    sendJson(res, 400, { error: message });
  }
}
