#!/usr/bin/env node
/**
 * Cadre — optional cloud scan proxy.
 *
 * The app is fully functional offline with its on-device coach. This is the "hybrid"
 * half: a ~100 line, dependency-free server that takes one downscaled frame, asks a
 * vision model for a composition proposal, and returns JSON the app already knows how
 * to consume (see src/vision/cloud.ts).
 *
 *   GEMINI_API_KEY=... node server/cloud-scan.js            # default, port 8787
 *   OPENAI_API_KEY=... PROVIDER=openai node server/cloud-scan.js
 *   SCAN_TOKEN=secret node server/cloud-scan.js             # require Bearer secret
 *
 * Deploy as-is to a Cloudflare Worker (swap http.createServer for export default { fetch }),
 * a VPS, or any Node host. Nothing is stored: the frame is forwarded and dropped.
 */

const http = require('node:http');

const PORT = Number(process.env.PORT || 8787);
const PROVIDER = (process.env.PROVIDER || 'gemini').toLowerCase();
const SCAN_TOKEN = process.env.SCAN_TOKEN || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

const SYSTEM = `You are a photography composition coach inside a camera app.
You are shown one frame from the user's live camera. Find the best photo inside it.

Return ONLY minified JSON, no prose, with this shape:
{"frame":{"x":0,"y":0,"w":0.5,"h":0.6},"subject":{"x":0,"y":0,"w":0.3,"h":0.3},
 "zoom":1,"idea":"short phrase, max 5 words","confidence":0.8,"note":"one short sentence"}

Rules:
- All coordinates are normalised 0..1 of the image, origin top-left; the frame must sit fully inside the image.
- frame is the crop the user should compose inside: put the subject on a rule-of-thirds intersection,
  leave headroom, do not include dead sky or empty foreground.
- subject is the main subject's bounding box inside that frame.
- zoom is a suggested optical zoom (1, 2, 3 or 5) so the frame is not a heavy digital crop.
- idea is a tiny label shown under the viewfinder, e.g. "Palms on the left third".
- Never refuse. If the scene is boring, propose the least boring frame you can.`;

async function askGemini(imageB64) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Object.assign(new Error('GEMINI_API_KEY is not set'), { status: 500 });
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${key}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [
        {
          role: 'user',
          parts: [
            { text: 'Find the frame in this scene. Return JSON only.' },
            { inlineData: { mimeType: 'image/jpeg', data: imageB64 } },
          ],
        },
      ],
      generationConfig: { temperature: 0.4, maxOutputTokens: 400, responseMimeType: 'application/json' },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    const err = new Error(`Gemini ${res.status}: ${body.slice(0, 240)}`);
    err.status = res.status === 429 ? 429 : 502;
    throw err;
  }
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
  return text;
}

async function askOpenAI(imageB64) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw Object.assign(new Error('OPENAI_API_KEY is not set'), { status: 500 });
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0.4,
      max_tokens: 400,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Find the frame in this scene. Return JSON only.' },
            { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${imageB64}` } },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    const err = new Error(`OpenAI ${res.status}: ${body.slice(0, 240)}`);
    err.status = res.status === 429 ? 429 : 502;
    throw err;
  }
  const json = await res.json();
  return json?.choices?.[0]?.message?.content ?? '';
}

function parseModelJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1) throw Object.assign(new Error('Model did not return JSON'), { status: 502 });
  const obj = JSON.parse(text.slice(start, end + 1));
  if (!obj.frame || typeof obj.frame.x !== 'number') {
    throw Object.assign(new Error('Model returned no frame'), { status: 502 });
  }
  return obj;
}

const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));

function normalise(obj) {
  const f = obj.frame;
  const w = Math.min(1, Math.max(0.1, clamp01(f.w)));
  const h = Math.min(1, Math.max(0.1, clamp01(f.h)));
  return {
    frame: { x: Math.min(clamp01(f.x), 1 - w), y: Math.min(clamp01(f.y), 1 - h), w, h },
    subject: obj.subject
      ? {
          x: clamp01(obj.subject.x),
          y: clamp01(obj.subject.y),
          w: Math.min(1, Math.max(0.05, clamp01(obj.subject.w))),
          h: Math.min(1, Math.max(0.05, clamp01(obj.subject.h))),
        }
      : undefined,
    zoom: [1, 2, 3, 5].includes(Number(obj.zoom)) ? Number(obj.zoom) : 1,
    idea: typeof obj.idea === 'string' ? obj.idea.slice(0, 40) : 'Found the shot',
    confidence: Math.min(1, Math.max(0, Number(obj.confidence) || 0.75)),
    note: typeof obj.note === 'string' ? obj.note.slice(0, 160) : undefined,
  };
}

const server = http.createServer(async (req, res) => {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors).end();
    return;
  }
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, provider: PROVIDER }));
    return;
  }
  if (req.method !== 'POST' || !req.url.startsWith('/scan')) {
    res.writeHead(404, cors).end('not found');
    return;
  }
  if (SCAN_TOKEN && req.headers.authorization !== `Bearer ${SCAN_TOKEN}`) {
    res.writeHead(401, { ...cors, 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'unauthorised' }));
    return;
  }

  let raw = '';
  req.on('data', (chunk) => {
    raw += chunk;
    if (raw.length > 12_000_000) req.destroy();
  });
  req.on('end', async () => {
    try {
      const body = JSON.parse(raw || '{}');
      const image = String(body.image || '').replace(/^data:[^;]+;base64,/, '');
      if (image.length < 1000) throw Object.assign(new Error('image is missing'), { status: 400 });

      const text = PROVIDER === 'openai' ? await askOpenAI(image) : await askGemini(image);
      const proposal = normalise(parseModelJson(text));
      res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }).end(JSON.stringify(proposal));
    } catch (err) {
      const status = err.status || 500;
      res.writeHead(status, { ...cors, 'Content-Type': 'application/json' }).end(
        JSON.stringify({ error: err.message || 'scan failed' }),
      );
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Cadre scan proxy on http://0.0.0.0:${PORT}  (provider: ${PROVIDER})`);
  console.log(`App: Settings → Scan engine → Cloud → endpoint http://<host>:${PORT}/scan`);
});
