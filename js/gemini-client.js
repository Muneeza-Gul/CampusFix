/* ==========================================================================
   CampusFix — Secure Backend AI Client
   Note: Never contains API keys or direct Google AI endpoints.
   All Gemini calls go through the server's /api/analyze-complaint endpoint.
   ========================================================================== */

(function (global) {
  "use strict";

  const Store = global.CampusFixStore;

  function validateAnalysisPayload(data) {
    if (!data || typeof data !== "object" || data.aiAvailable !== true) {
      return {
        aiAvailable: false,
        reason:
          (data && typeof data.reason === "string" && data.reason) ||
          "AI analysis unavailable."
      };
    }

    const analysis = data.analysis;
    if (!analysis || typeof analysis !== "object") {
      return { aiAvailable: false, reason: "Invalid AI payload." };
    }

    const categories = Store ? Store.CATEGORIES : [];
    const priorities = Store ? Store.PRIORITIES : ["Low", "Normal", "High", "Urgent"];

    const category =
      typeof analysis.suggestedCategory === "string"
        ? analysis.suggestedCategory.trim()
        : "";
    const priority =
      typeof analysis.suggestedPriority === "string"
        ? analysis.suggestedPriority.trim()
        : "";
    const summary =
      typeof analysis.summary === "string"
        ? analysis.summary.replace(/\s+/g, " ").trim()
        : "";

    if (!categories.includes(category) || !priorities.includes(priority) || summary.length < 5) {
      return {
        aiAvailable: false,
        reason: "AI response failed client-side validation."
      };
    }

    return {
      aiAvailable: true,
      model: typeof data.model === "string" ? data.model : "gemini",
      analysis: {
        suggestedCategory: category,
        summary: summary.slice(0, 220),
        suggestedPriority: priority
      }
    };
  }

  async function checkHealth() {
    if (global.location && global.location.protocol === "file:") {
      return { backendReachable: false, geminiConfigured: false };
    }

    const controller = new AbortController();
    const timer = setTimeout(function () {
      controller.abort();
    }, 3000);

    try {
      const res = await fetch("/api/health", {
        method: "GET",
        signal: controller.signal
      });
      if (!res.ok) {
        return { backendReachable: false, geminiConfigured: false };
      }
      const data = await res.json();
      return {
        backendReachable: Boolean(data && data.ok),
        geminiConfigured: Boolean(data && data.geminiConfigured),
        model: data && data.model ? String(data.model) : ""
      };
    } catch (err) {
      return { backendReachable: false, geminiConfigured: false };
    } finally {
      clearTimeout(timer);
    }
  }

  async function analyzeComplaint(payload) {
    if (global.location && global.location.protocol === "file:") {
      return {
        aiAvailable: false,
        reason: "Opened via file:// — run the Node server for Gemini analysis."
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(function () {
      controller.abort();
    }, 12000);

    try {
      const res = await fetch("/api/analyze-complaint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: payload.description,
          selectedCategory: payload.category,
          department: payload.department,
          building: payload.building,
          roomNumber: payload.roomNumber
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        return {
          aiAvailable: false,
          reason: "Backend returned HTTP " + res.status + "."
        };
      }

      const json = await res.json();
      return validateAnalysisPayload(json);
    } catch (err) {
      return {
        aiAvailable: false,
        reason: "Backend server unreachable; submitted without AI analysis."
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function updateRuntimeBanner(bannerId, pillId, textId) {
    const pill = document.getElementById(pillId);
    const text = document.getElementById(textId);
    if (!pill || !text) return;

    const health = await checkHealth();
    if (health.backendReachable && health.geminiConfigured) {
      pill.textContent = "Gemini AI Ready";
      text.innerHTML =
        "Secure Node backend connected (<code>" +
        (Store ? Store.escapeHtml(health.model) : "Gemini") +
        "</code> server-side key). Complaints save to browser <code>localStorage</code>.";
    } else if (health.backendReachable) {
      pill.textContent = "Backend Connected";
      text.innerHTML =
        "Node server is running, but <code>GEMINI_API_KEY</code> is not set in <code>.env</code>. Submissions still save normally without AI triage.";
    } else {
      pill.textContent = "Offline / Frontend Mode";
      text.innerHTML =
        "Secure backend not detected (run <code>npm start</code> for Gemini triage). Complaints still save locally in <code>localStorage</code>.";
    }
  }

  global.CampusFixAI = {
    checkHealth: checkHealth,
    analyzeComplaint: analyzeComplaint,
    validateAnalysisPayload: validateAnalysisPayload,
    updateRuntimeBanner: updateRuntimeBanner
  };
})(window);
