'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;

const ALLOWED_CATEGORIES = [
  'Electrical',
  'Plumbing',
  'Cleanliness',
  'Furniture',
  'Laboratory Equipment',
  'Classroom Equipment',
  'Other',
];

const ALLOWED_PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const BLOCKED_FILES = new Set([
  '.env',
  '.env.local',
  'env.env',
  '.envexample.example',
  '.gitignore',
  '.gitignore.txt',
  'server.js',
  'package.json',
  'package-lock.json',
]);

/**
 * Load key=value pairs from local env files without overwriting existing process.env values.
 */
function loadEnvFiles() {
  const candidates = ['.env.local', '.env', 'env.env'];
  for (const filename of candidates) {
    const filePath = path.join(ROOT_DIR, filename);
    if (!fs.existsSync(filePath)) continue;

    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const lines = raw.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;

        const key = trimmed.slice(0, eqIdx).trim();
        let value = trimmed.slice(eqIdx + 1).trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }

        if (key && process.env[key] === undefined) {
          process.env[key] = value;
        }
      }
    } catch (err) {
      console.warn(`Warning: Could not read ${filename}: ${err.message}`);
    }
  }
}

loadEnvFiles();

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();

function getGeminiApiKey() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'your_google_gemini_api_key_here') {
    return '';
  }
  return key;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

/**
 * Validate and normalize the structured JSON returned by Gemini.
 */
function validateGeminiAnalysis(rawObj) {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    throw new Error('AI response is not a JSON object');
  }

  const suggestedCategory =
    typeof rawObj.suggestedCategory === 'string' ? rawObj.suggestedCategory.trim() : '';
  if (!ALLOWED_CATEGORIES.includes(suggestedCategory)) {
    throw new Error(`Invalid suggestedCategory: "${suggestedCategory}"`);
  }

  const suggestedPriority =
    typeof rawObj.suggestedPriority === 'string' ? rawObj.suggestedPriority.trim() : '';
  if (!ALLOWED_PRIORITIES.includes(suggestedPriority)) {
    throw new Error(`Invalid suggestedPriority: "${suggestedPriority}"`);
  }

  const rawSummary = typeof rawObj.summary === 'string' ? rawObj.summary.trim() : '';
  if (rawSummary.length < 5) {
    throw new Error('AI summary is missing or too short');
  }
  const summary = rawSummary.replace(/\s+/g, ' ').slice(0, 220);

  const reasoning =
    typeof rawObj.reasoning === 'string'
      ? rawObj.reasoning.trim().replace(/\s+/g, ' ').slice(0, 220)
      : '';

  return {
    suggestedCategory,
    summary,
    suggestedPriority,
    reasoning,
    isAiSuggestion: true,
    analyzedAt: new Date().toISOString(),
  };
}

async function analyzeWithGemini(complaintInput) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server');
    err.statusCode = 503;
    throw err;
  }

  const prompt = [
    'You are a university campus maintenance triage assistant for CampusFix.',
    'Analyze the student complaint below and return a JSON object with:',
    `1. "suggestedCategory": exactly one of [${ALLOWED_CATEGORIES.map((c) => `"${c}"`).join(', ')}]`,
    '2. "summary": one short, clear sentence (max 160 characters) summarizing the issue for maintenance staff.',
    '3. "suggestedPriority": exactly one of ["Low", "Normal", "High", "Urgent"] based on safety risk, urgency, and campus impact:',
    '   - "Urgent": immediate safety hazard (sparking wires, gas/smoke smell, flooding, exposed live electrical, structural danger).',
    '   - "High": major disruption to classes/labs or worsening damage (active water leak, broken lab equipment, AC/power outage in active room).',
    '   - "Normal": standard maintenance issue (broken projector, flickering light, jammed door, clogged sink).',
    '   - "Low": minor cosmetic or non-urgent issue (scuffed paint, squeaky chair, minor cleanliness request).',
    '4. "reasoning": one brief phrase explaining the suggested priority.',
    '',
    'Student Complaint Details:',
    `- Student-selected category: ${complaintInput.selectedCategory || 'Not specified'}`,
    `- Department: ${complaintInput.department || 'Not specified'}`,
    `- Building: ${complaintInput.building || 'Not specified'}`,
    `- Room: ${complaintInput.roomNumber || 'Not specified'}`,
    `- Description: ${complaintInput.description}`,
  ].join('\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    GEMINI_MODEL
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 300,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              suggestedCategory: {
                type: 'STRING',
                enum: ALLOWED_CATEGORIES,
              },
              summary: {
                type: 'STRING',
              },
              suggestedPriority: {
                type: 'STRING',
                enum: ALLOWED_PRIORITIES,
              },
              reasoning: {
                type: 'STRING',
              },
            },
            required: ['suggestedCategory', 'summary', 'suggestedPriority'],
          },
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      const err = new Error(
        `Gemini API request failed with status ${response.status}${errText ? '' : ''}`
      );
      err.statusCode = 502;
      throw err;
    }

    const data = await response.json();
    const textPart = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof textPart !== 'string' || !textPart.trim()) {
      const err = new Error('Gemini API returned an empty response');
      err.statusCode = 502;
      throw err;
    }

    const cleaned = textPart
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsed = JSON.parse(cleaned);
    return validateGeminiAnalysis(parsed);
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('Gemini API request timed out');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

function serveStaticFile(reqPath, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  const decodedPath = decodeURIComponent(cleanPath);
  const resolvedPath = path.normalize(path.join(ROOT_DIR, decodedPath));

  if (!resolvedPath.startsWith(ROOT_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const baseName = path.basename(resolvedPath).toLowerCase();
  if (BLOCKED_FILES.has(baseName)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(resolvedPath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(resolvedPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(resolvedPath).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  if (req.method === 'GET' && (pathname === '/api/health' || pathname === '/api/status')) {
    const geminiConfigured = Boolean(getGeminiApiKey());
    return sendJson(res, 200, {
      ok: true,
      geminiConfigured,
      model: GEMINI_MODEL,
      categories: ALLOWED_CATEGORIES,
      priorities: ALLOWED_PRIORITIES,
    });
  }

  if (req.method === 'POST' && pathname === '/api/analyze-complaint') {
    try {
      const body = await readJsonBody(req);
      const description = typeof body.description === 'string' ? body.description.trim() : '';

      if (description.length < 10) {
        return sendJson(res, 400, {
          ok: false,
          available: Boolean(getGeminiApiKey()),
          error: 'Description must be at least 10 characters.',
        });
      }

      const analysis = await analyzeWithGemini({
        description: description.slice(0, 1000),
        selectedCategory: typeof body.selectedCategory === 'string' ? body.selectedCategory.trim() : '',
        department: typeof body.department === 'string' ? body.department.trim() : '',
        building: typeof body.building === 'string' ? body.building.trim() : '',
        roomNumber: typeof body.roomNumber === 'string' ? body.roomNumber.trim() : '',
      });

      return sendJson(res, 200, {
        ok: true,
        available: true,
        model: GEMINI_MODEL,
        analysis,
      });
    } catch (err) {
      const statusCode = err.statusCode || 502;
      return sendJson(res, statusCode, {
        ok: false,
        available: false,
        error: err.message || 'AI analysis unavailable',
      });
    }
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    return serveStaticFile(pathname, res);
  }

  sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
});

server.listen(PORT, () => {
  const configured = Boolean(getGeminiApiKey());
  console.log(`CampusFix server running at http://localhost:${PORT}`);
  console.log(
    `Gemini AI triage: ${configured ? `ENABLED (${GEMINI_MODEL})` : 'DISABLED (GEMINI_API_KEY not set)'}`
  );
});
