(function (global) {
  'use strict';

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

  /**
   * Client-side validation of the structured AI response before displaying or storing it.
   */
  function validateAnalysisPayload(analysis) {
    if (!analysis || typeof analysis !== 'object') return null;

    const suggestedCategory =
      typeof analysis.suggestedCategory === 'string' ? analysis.suggestedCategory.trim() : '';
    const suggestedPriority =
      typeof analysis.suggestedPriority === 'string' ? analysis.suggestedPriority.trim() : '';
    const summary = typeof analysis.summary === 'string' ? analysis.summary.trim() : '';
    const reasoning = typeof analysis.reasoning === 'string' ? analysis.reasoning.trim() : '';

    if (!ALLOWED_CATEGORIES.includes(suggestedCategory)) return null;
    if (!ALLOWED_PRIORITIES.includes(suggestedPriority)) return null;
    if (summary.length < 5) return null;

    return {
      suggestedCategory,
      summary,
      suggestedPriority,
      reasoning,
      isAiSuggestion: true,
      analyzedAt: analysis.analyzedAt || new Date().toISOString(),
    };
  }

  async function checkBackendStatus() {
    const pill = document.getElementById('runtimeBannerPill');
    const text = document.getElementById('runtimeBannerText');
    const banner = document.getElementById('runtimeStatusBanner');

    const isFileProtocol = global.location.protocol === 'file:';
    if (isFileProtocol) {
      if (pill) {
        pill.textContent = 'Static File Mode';
        pill.className = 'demo-pill pill-warn';
      }
      if (text) {
        text.innerHTML =
          'Opened via <code>file://</code>. Start the Node server (<code>npm start</code>) to enable secure Gemini AI triage. Complaints still save locally.';
      }
      if (banner) banner.dataset.backendState = 'offline';
      return { ok: false, geminiConfigured: false };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    try {
      const res = await fetch('/api/health', {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      if (data.geminiConfigured) {
        if (pill) {
          pill.textContent = 'AI Backend Active';
          pill.className = 'demo-pill pill-success';
        }
        if (text) {
          text.textContent = `Secure Gemini backend connected (${data.model || 'gemini'}). Complaints are analyzed for category, summary, and an AI-suggested priority for admin approval.`;
        }
        if (banner) banner.dataset.backendState = 'ready';
      } else {
        if (pill) {
          pill.textContent = 'Backend Ready (AI Off)';
          pill.className = 'demo-pill pill-warn';
        }
        if (text) {
          text.innerHTML =
            'Node backend is running, but <code>GEMINI_API_KEY</code> is not configured in <code>.env</code>. Complaint submission still works normally.';
        }
        if (banner) banner.dataset.backendState = 'no-key';
      }

      return data;
    } catch {
      if (pill) {
        pill.textContent = 'Offline / Local Mode';
        pill.className = 'demo-pill pill-warn';
      }
      if (text) {
        text.innerHTML =
          'Secure backend unreachable. Complaints save in <code>localStorage</code> and submit normally without AI triage.';
      }
      if (banner) banner.dataset.backendState = 'offline';
      return { ok: false, geminiConfigured: false };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Request AI analysis from the backend. Never throws; returns { ok, analysis, error }.
   */
  async function analyzeComplaint(payload) {
    if (global.location.protocol === 'file:') {
      return {
        ok: false,
        available: false,
        analysis: null,
        error: 'Backend server is required for AI analysis.',
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);

    try {
      const res = await fetch('/api/analyze-complaint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          description: payload.description,
          selectedCategory: payload.category,
          department: payload.department,
          building: payload.building,
          roomNumber: payload.roomNumber,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !data.ok) {
        return {
          ok: false,
          available: Boolean(data && data.available),
          analysis: null,
          error: (data && data.error) || 'Gemini analysis unavailable.',
        };
      }

      const validated = validateAnalysisPayload(data.analysis);
      if (!validated) {
        return {
          ok: false,
          available: false,
          analysis: null,
          error: 'AI response failed client-side validation.',
        };
      }

      return {
        ok: true,
        available: true,
        model: data.model || '',
        analysis: validated,
      };
    } catch (err) {
      return {
        ok: false,
        available: false,
        analysis: null,
        error: err.name === 'AbortError' ? 'AI analysis timed out.' : 'Backend unreachable.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  global.CampusFixGemini = {
    checkBackendStatus,
    analyzeComplaint,
    validateAnalysisPayload,
  };
})(window);
