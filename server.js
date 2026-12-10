/* ==========================================================================
   CampusFix — Secure Backend Server (Zero External Dependencies)
   - Serves static frontend files (HTML, CSS, JS)
   - Keeps GEMINI_API_KEY strictly on the server side in process.env
   - Exposes POST /api/analyze-complaint with strict schema validation
   ========================================================================== */

"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT_DIR = __dirname;

const CATEGORIES = [
  "Electrical",
  "Plumbing",
  "Cleanliness",
  "Furniture",
  "Laboratory Equipment",
  "Classroom Equipment",
  "Other"
];

const PRIORITIES = ["Low", "Normal", "High", "Urgent"];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml"
};

/**
 * Loads key=value pairs from .env into process.env if not already set.
 */
function loadEnvFile() {
  const envPath = path.join(ROOT_DIR, ".env");
  if (!fs.existsSync(envPath)) {
    return;
  }

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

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
}

loadEnvFile();

const PORT = parseInt(process.env.PORT || "3000", 10) || 3000;
const GEMINI_MODEL = (process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();

function getApiKey() {
  const key = (process.env.GEMINI_API_KEY || "").trim();
  if (!key || key === "your_google_gemini_api_key_here") {
    return "";
  }
  return key;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readJsonBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];

    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("Request payload too large."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        const parsed = raw ? JSON.parse(raw) : {};
        resolve(parsed);
      } catch (err) {
        reject(new Error("Invalid JSON request body."));
      }
    });

    req.on("error", (err) => reject(err));
  });
}

function stripCodeFences(text) {
  const trimmed = String(text || "").trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

/**
 * Validates the parsed Gemini JSON response against strict CampusFix rules.
 */
function validateGeminiAnalysis(candidate) {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    return { valid: false, error: "AI response must be a JSON object." };
  }

  const suggestedCategory =
    typeof candidate.suggestedCategory === "string"
      ? candidate.suggestedCategory.trim()
      : "";
  const suggestedPriority =
    typeof candidate.suggestedPriority === "string"
      ? candidate.suggestedPriority.trim()
      : "";
  const rawSummary =
    typeof candidate.summary === "string"
      ? candidate.summary.replace(/\s+/g, " ").trim()
      : "";

  if (!CATEGORIES.includes(suggestedCategory)) {
    return {
      valid: false,
      error: "AI returned an unsupported category."
    };
  }

  if (!PRIORITIES.includes(suggestedPriority)) {
    return {
      valid: false,
      error: "AI returned an unsupported priority level."
    };
  }

  if (rawSummary.length < 5) {
    return {
      valid: false,
      error: "AI returned an empty or invalid summary."
    };
  }

  const summary =
    rawSummary.length > 220 ? rawSummary.slice(0, 217) + "..." : rawSummary;

  return {
    valid: true,
    analysis: {
      suggestedCategory,
      summary,
      suggestedPriority
    }
  };
}

async function analyzeWithGemini(complaintInput) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return {
      aiAvailable: false,
      reason: "GEMINI_API_KEY is not configured on the server."
    };
  }

  const endpoint =
    "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(GEMINI_MODEL) +
    ":generateContent";

  const systemPrompt = [
    "You are a university campus maintenance triage assistant.",
    "Analyze the student's complaint and return ONLY valid JSON matching the schema.",
    "Choose suggestedCategory strictly from: " + CATEGORIES.join(", ") + ".",
    "Choose suggestedPriority strictly from: Low, Normal, High, Urgent.",
    "Priority guidelines:",
    "- Urgent: immediate safety/security hazard (sparking wires, gas smell, heavy flooding, structural danger, lab chemical hazard).",
    "- High: major disruption to classes/labs or worsening damage (broken lab fume hood, dead room power, leaking pipe).",
    "- Normal: standard repair needed without immediate danger (projector issue, clogged sink, broken chair).",
    "- Low: minor cosmetic or non-urgent cleanliness/wear issue.",
    "Write summary as one clear, concise sentence (under 20 words) suitable for a maintenance technician."
  ].join("\n");

  const userPrompt = [
    "Student Complaint Details:",
    "- Selected Category: " + (complaintInput.selectedCategory || "Not specified"),
    "- Department: " + (complaintInput.department || "Not specified"),
    "- Building: " + (complaintInput.building || "Not specified"),
    "- Room: " + (complaintInput.roomNumber || "Not specified"),
    "- Description: " + complaintInput.description
  ].join("\n");

  const requestBody = {
    systemInstruction: {
      parts: [{ text: systemPrompt }]
    },
    contents: [
      {
        role: "user",
        parts: [{ text: userPrompt }]
      }
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 256,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          suggestedCategory: {
            type: "STRING",
            enum: CATEGORIES
          },
          summary: {
            type: "STRING"
          },
          suggestedPriority: {
            type: "STRING",
            enum: PRIORITIES
          }
        },
        required: ["suggestedCategory", "summary", "suggestedPriority"]
      }
    }
  };

  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(12000)
    });
  } catch (err) {
    return {
      aiAvailable: false,
      reason: "Could not reach Gemini API (" + err.message + ")."
    };
  }

  if (!response.ok) {
    return {
      aiAvailable: false,
      reason: "Gemini API returned HTTP " + response.status + "."
    };
  }

  let apiData;
  try {
    apiData = await response.json();
  } catch (err) {
    return {
      aiAvailable: false,
      reason: "Gemini API returned non-JSON response."
    };
  }

  const rawText =
    apiData &&
    Array.isArray(apiData.candidates) &&
    apiData.candidates[0] &&
    apiData.candidates[0].content &&
    Array.isArray(apiData.candidates[0].content.parts) &&
    apiData.candidates[0].content.parts[0] &&
    apiData.candidates[0].content.parts[0].text;

  if (!rawText) {
    return {
      aiAvailable: false,
      reason: "Gemini API returned an empty candidate."
    };
  }

  let parsedOutput;
  try {
    parsedOutput = JSON.parse(stripCodeFences(rawText));
  } catch (err) {
    return {
      aiAvailable: false,
      reason: "Gemini output could not be parsed as JSON."
    };
  }

  const validation = validateGeminiAnalysis(parsedOutput);
  if (!validation.valid) {
    return {
      aiAvailable: false,
      reason: validation.error
    };
  }

  return {
    aiAvailable: true,
    model: GEMINI_MODEL,
    analysis: validation.analysis
  };
}

function serveStaticFile(reqPath, res) {
  let relativePath = reqPath === "/" ? "/index.html" : reqPath;
  try {
    relativePath = decodeURIComponent(relativePath);
  } catch (err) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }

  // Prevent exposing hidden config/server files directly over HTTP
  const cleanRel = relativePath.replace(/^\/+/, "");
  const blockedPrefixes = [".env", ".git", "server.js", "package.json", "node_modules"];
  if (
    blockedPrefixes.some(
      (prefix) => cleanRel === prefix || cleanRel.startsWith(prefix + "/")
    )
  ) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  const resolvedPath = path.resolve(ROOT_DIR, cleanRel);
  if (!resolvedPath.startsWith(ROOT_DIR + path.sep) && resolvedPath !== ROOT_DIR) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.stat(resolvedPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }

    const ext = path.extname(resolvedPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";

    fs.readFile(resolvedPath, (readErr, data) => {
      if (readErr) {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Internal Server Error");
        return;
      }
      res.writeHead(200, { "Content-Type": contentType });
      res.end(data);
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost:" + PORT);

  if (req.method === "GET" && url.pathname === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      geminiConfigured: Boolean(getApiKey()),
      model: GEMINI_MODEL
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/analyze-complaint") {
    let body;
    try {
      body = await readJsonBody(req, 32 * 1024);
    } catch (err) {
      sendJson(res, 400, {
        aiAvailable: false,
        reason: err.message
      });
      return;
    }

    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    if (description.length < 10 || description.length > 1500) {
      sendJson(res, 400, {
        aiAvailable: false,
        reason: "Description must be between 10 and 1500 characters."
      });
      return;
    }

    const result = await analyzeWithGemini({
      description,
      selectedCategory:
        typeof body.selectedCategory === "string" ? body.selectedCategory.trim() : "",
      department: typeof body.department === "string" ? body.department.trim() : "",
      building: typeof body.building === "string" ? body.building.trim() : "",
      roomNumber: typeof body.roomNumber === "string" ? body.roomNumber.trim() : ""
    });

    sendJson(res, 200, result);
    return;
  }

  if (req.method === "GET" || req.method === "HEAD") {
    serveStaticFile(url.pathname, res);
    return;
  }

  res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Method Not Allowed");
});

server.listen(PORT, () => {
  const configured = Boolean(getApiKey());
  console.log("CampusFix server running at http://localhost:" + PORT);
  console.log(
    "Gemini AI status: " +
      (configured
        ? "Configured (" + GEMINI_MODEL + ")"
        : "Not configured (set GEMINI_API_KEY in .env to enable AI triage)")
  );
});
