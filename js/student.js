(function () {
  'use strict';

  const Storage = window.CampusFixStorage;
  const Gemini = window.CampusFixGemini;

  const state = {
    statusFilter: 'All',
    searchQuery: '',
    imageData: '',
    imageName: '',
  };

  let toastTimer = null;

  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3400);
  }

  function setupNavigation() {
    const toggle = document.getElementById('navToggle');
    const nav = document.getElementById('primaryNav');
    if (!toggle || !nav) return;

    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      nav.classList.toggle('open', !expanded);
    });
  }

  function updateHeroStats() {
    const stats = Storage.getStats();
    const map = {
      heroStatTotal: stats.total,
      heroStatSubmitted: stats.submitted,
      heroStatProgress: stats.inProgress,
      heroStatResolved: stats.resolved,
    };
    for (const [id, val] of Object.entries(map)) {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    }
  }

  function setFieldError(fieldId, errorId, message) {
    const field = document.getElementById(fieldId);
    const err = document.getElementById(errorId);
    if (field) {
      field.classList.toggle('is-invalid', Boolean(message));
    }
    if (err) {
      err.textContent = message || '';
      err.hidden = !message;
    }
  }

  function clearAllErrors() {
    setFieldError('category', 'categoryError', '');
    setFieldError('department', 'departmentError', '');
    setFieldError('building', 'buildingError', '');
    setFieldError('roomNumber', 'roomNumberError', '');
    setFieldError('description', 'descriptionError', '');
  }

  function resizeImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 900;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        };
        img.onerror = () => reject(new Error('Invalid image'));
        img.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    });
  }

  function setupImageUpload() {
    const input = document.getElementById('imageInput');
    const wrap = document.getElementById('imagePreviewWrap');
    const img = document.getElementById('imagePreviewImg');
    const nameEl = document.getElementById('imagePreviewName');
    const removeBtn = document.getElementById('removeImageBtn');

    if (!input) return;

    const clearImage = () => {
      state.imageData = '';
      state.imageName = '';
      input.value = '';
      if (wrap) wrap.hidden = true;
      if (img) img.src = '';
      if (nameEl) nameEl.textContent = '';
    };

    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) {
        clearImage();
        return;
      }
      if (!file.type.startsWith('image/')) {
        showToast('Please select a valid image file (JPG, PNG, WebP).');
        clearImage();
        return;
      }
      try {
        const resized = await resizeImageFile(file);
        state.imageData = resized;
        state.imageName = file.name;
        if (img) img.src = resized;
        if (nameEl) nameEl.textContent = file.name;
        if (wrap) wrap.hidden = false;
      } catch {
        showToast('Could not process the selected image.');
        clearImage();
      }
    });

    if (removeBtn) {
      removeBtn.addEventListener('click', clearImage);
    }

    return clearImage;
  }

  function priorityBadgeClass(priority) {
    switch (priority) {
      case 'Urgent':
        return 'badge-priority-urgent';
      case 'High':
        return 'badge-priority-high';
      case 'Normal':
        return 'badge-priority-normal';
      case 'Low':
        return 'badge-priority-low';
      default:
        return 'badge-neutral';
    }
  }

  function statusBadgeClass(status) {
    switch (status) {
      case 'Resolved':
        return 'badge-status-resolved';
      case 'In Progress':
        return 'badge-status-progress';
      default:
        return 'badge-status-submitted';
    }
  }

  function renderPrioritySummaryHtml(item) {
    const esc = Storage.escapeHtml;
    if (item.priority) {
      const note =
        item.priorityStatus === 'Approved'
          ? 'Admin Approved'
          : item.priorityStatus === 'Overridden'
          ? 'Admin Adjusted'
          : 'Admin Assigned';
      return `<span class="badge ${priorityBadgeClass(item.priority)}">${esc(
        item.priority
      )} Priority</span> <span class="meta-muted">(${esc(note)})</span>`;
    }

    if (item.aiAnalysis && item.aiAnalysis.suggestedPriority) {
      return `<span class="badge ${priorityBadgeClass(
        item.aiAnalysis.suggestedPriority
      )}">AI Suggested: ${esc(
        item.aiAnalysis.suggestedPriority
      )}</span> <span class="meta-muted">(Awaiting Admin Approval)</span>`;
    }

    return '<span class="badge badge-neutral">Priority Unassigned</span>';
  }

  function renderSubmissionAiBox(record, aiResult) {
    const box = document.getElementById('submissionAiSummary');
    if (!box) return;
    const esc = Storage.escapeHtml;

    if (record.aiAnalysis) {
      const a = record.aiAnalysis;
      box.innerHTML = `
        <div class="ai-insight-header">
          <span class="ai-tag">Gemini AI Triage</span>
          <span class="meta-muted">Pending Administrator Review</span>
        </div>
        <div class="ai-insight-grid">
          <div><strong>Suggested Category:</strong> ${esc(a.suggestedCategory)}</div>
          <div>
            <strong>AI-Suggested Priority:</strong>
            <span class="badge ${priorityBadgeClass(a.suggestedPriority)}">${esc(
        a.suggestedPriority
      )}</span>
            <span class="meta-muted">(AI Suggestion — Admin must approve or change)</span>
          </div>
          <div class="ai-insight-full"><strong>AI Summary:</strong> ${esc(a.summary)}</div>
          ${
            a.reasoning
              ? `<div class="ai-insight-full meta-muted"><strong>Reason:</strong> ${esc(
                  a.reasoning
                )}</div>`
              : ''
          }
        </div>
      `;
      box.hidden = false;
      return;
    }

    box.innerHTML = `
      <div class="ai-insight-header">
        <span class="ai-tag ai-tag-muted">AI Triage Unavailable</span>
      </div>
      <p class="meta-muted" style="margin: 4px 0 0;">
        ${esc(
          (aiResult && aiResult.error) ||
            'Gemini is currently unavailable. Your complaint was submitted normally and will be reviewed by an administrator.'
        )}
      </p>
    `;
    box.hidden = false;
  }

  function setupForm(clearImage) {
    const form = document.getElementById('complaintForm');
    const descEl = document.getElementById('description');
    const descCountEl = document.getElementById('descCount');
    const submitBtn = document.getElementById('submitComplaintBtn');
    const resetBtn = document.getElementById('resetFormBtn');
    const successBox = document.getElementById('submissionSuccess');

    if (!form) return;

    if (descEl && descCountEl) {
      const updateCount = () => {
        descCountEl.textContent = `${descEl.value.length} / 600`;
      };
      descEl.addEventListener('input', updateCount);
      updateCount();
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        form.reset();
        clearAllErrors();
        if (clearImage) clearImage();
        if (descCountEl) descCountEl.textContent = '0 / 600';
        if (successBox) successBox.hidden = true;
      });
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearAllErrors();

      const category = document.getElementById('category').value.trim();
      const department = document.getElementById('department').value.trim();
      const building = document.getElementById('building').value.trim();
      const roomNumber = document.getElementById('roomNumber').value.trim();
      const description = document.getElementById('description').value.trim();

      let valid = true;
      if (!category) {
        setFieldError('category', 'categoryError', 'Please select an issue category.');
        valid = false;
      }
      if (!department) {
        setFieldError('department', 'departmentError', 'Please enter your department.');
        valid = false;
      }
      if (!building) {
        setFieldError('building', 'buildingError', 'Please enter the building name.');
        valid = false;
      }
      if (!roomNumber) {
        setFieldError('roomNumber', 'roomNumberError', 'Please enter the room or lab number.');
        valid = false;
      }
      if (description.length < 10) {
        setFieldError(
          'description',
          'descriptionError',
          'Please provide at least 10 characters describing the issue.'
        );
        valid = false;
      }

      if (!valid) {
        showToast('Please fix the highlighted form fields.');
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Analyzing & Submitting...';
      }

      let aiResult = { ok: false, analysis: null };
      try {
        aiResult = await Gemini.analyzeComplaint({
          category,
          department,
          building,
          roomNumber,
          description,
        });
      } catch {
        aiResult = { ok: false, analysis: null };
      }

      const record = Storage.addComplaint({
        category,
        department,
        building,
        roomNumber,
        description,
        imageData: state.imageData,
        imageName: state.imageName,
        aiAnalysis: aiResult.ok ? aiResult.analysis : null,
      });

      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Complaint';
      }

      form.reset();
      if (clearImage) clearImage();
      if (descCountEl) descCountEl.textContent = '0 / 600';

      const idEl = document.getElementById('newComplaintId');
      const metaEl = document.getElementById('submissionMeta');
      if (idEl) idEl.textContent = record.id;
      if (metaEl) {
        metaEl.textContent = `${record.category} • ${record.building}, ${record.roomNumber} (${record.department})`;
      }
      renderSubmissionAiBox(record, aiResult);
      if (successBox) {
        successBox.hidden = false;
        successBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      updateHeroStats();
      renderComplaintsList();
      showToast(`Complaint ${record.id} submitted.`);
    });
  }

  function openDetailModal(complaintId) {
    const modal = document.getElementById('detailModal');
    const titleEl = document.getElementById('modalTitle');
    const bodyEl = document.getElementById('modalBody');
    if (!modal || !bodyEl) return;

    const item = Storage.getComplaints().find((c) => c.id === complaintId);
    if (!item) return;

    const esc = Storage.escapeHtml;
    if (titleEl) titleEl.textContent = `Complaint ${item.id}`;

    const aiSection = item.aiAnalysis
      ? `
        <div class="ai-insight-box" style="margin-top: 12px;">
          <div class="ai-insight-header">
            <span class="ai-tag">Gemini AI Analysis</span>
            <span class="meta-muted">${esc(Storage.formatDate(item.aiAnalysis.analyzedAt))}</span>
          </div>
          <p style="margin: 6px 0;"><strong>AI Summary:</strong> ${esc(item.aiAnalysis.summary)}</p>
          <p style="margin: 6px 0;"><strong>Suggested Category:</strong> ${esc(
            item.aiAnalysis.suggestedCategory
          )}</p>
          <p style="margin: 6px 0;">
            <strong>AI-Suggested Priority:</strong>
            <span class="badge ${priorityBadgeClass(item.aiAnalysis.suggestedPriority)}">${esc(
          item.aiAnalysis.suggestedPriority
        )}</span>
            <span class="meta-muted">(AI Suggestion)</span>
          </p>
          ${
            item.aiAnalysis.reasoning
              ? `<p class="meta-muted" style="margin: 6px 0 0;"><strong>Reason:</strong> ${esc(
                  item.aiAnalysis.reasoning
                )}</p>`
              : ''
          }
        </div>
      `
      : '';

    bodyEl.innerHTML = `
      <div class="modal-badges">
        <span class="badge ${statusBadgeClass(item.status)}">${esc(item.status)}</span>
        ${renderPrioritySummaryHtml(item)}
      </div>
      <dl class="detail-list">
        <dt>Category</dt><dd>${esc(item.category)}</dd>
        <dt>Department</dt><dd>${esc(item.department)}</dd>
        <dt>Location</dt><dd>${esc(item.building)} — ${esc(item.roomNumber)}</dd>
        <dt>Submitted</dt><dd>${esc(Storage.formatDate(item.createdAt))}</dd>
        <dt>Last Updated</dt><dd>${esc(Storage.formatDate(item.updatedAt))}</dd>
      </dl>
      <div class="detail-block">
        <strong>Description</strong>
        <p>${esc(item.description)}</p>
      </div>
      ${aiSection}
      ${
        item.adminNotes
          ? `<div class="detail-block"><strong>Administrator Notes</strong><p>${esc(
              item.adminNotes
            )}</p></div>`
          : ''
      }
      ${
        item.imageData
          ? `<div class="detail-block"><strong>Attached Photo</strong><img src="${item.imageData}" alt="Complaint photo" class="modal-photo" /></div>`
          : ''
      }
    `;

    modal.hidden = false;
  }

  function setupModal() {
    const modal = document.getElementById('detailModal');
    const closeBtn = document.getElementById('modalCloseBtn');
    if (!modal) return;

    const close = () => {
      modal.hidden = true;
    };

    if (closeBtn) closeBtn.addEventListener('click', close);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.hidden) close();
    });
  }

  function renderComplaintsList() {
    const container = document.getElementById('studentComplaintsList');
    if (!container) return;

    const esc = Storage.escapeHtml;
    const query = state.searchQuery.toLowerCase();
    const filtered = Storage.getComplaints().filter((item) => {
      if (state.statusFilter !== 'All' && item.status !== state.statusFilter) {
        return false;
      }
      if (!query) return true;
      const hay = [
        item.id,
        item.category,
        item.department,
        item.building,
        item.roomNumber,
        item.description,
        item.aiAnalysis ? item.aiAnalysis.summary : '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(query);
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="card empty-state">
          <h3>No matching complaints found</h3>
          <p>Try clearing your search or status filter, or submit a new maintenance request above.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered
      .map((item) => {
        const summaryText =
          item.aiAnalysis && item.aiAnalysis.summary
            ? `<p class="card-ai-summary"><span class="ai-tag-inline">AI Summary</span> ${esc(
                item.aiAnalysis.summary
              )}</p>`
            : '';

        return `
          <article class="card complaint-card">
            <div class="complaint-card-top">
              <span class="complaint-id">${esc(item.id)}</span>
              <span class="badge ${statusBadgeClass(item.status)}">${esc(item.status)}</span>
            </div>
            <h3 class="complaint-card-title">${esc(item.category)}</h3>
            <p class="complaint-card-loc">${esc(item.building)} • ${esc(item.roomNumber)} (${esc(
          item.department
        )})</p>
            ${summaryText}
            <p class="complaint-card-desc">${esc(item.description)}</p>
            <div class="complaint-card-priority">${renderPrioritySummaryHtml(item)}</div>
            <div class="complaint-card-foot">
              <span class="meta-muted">${esc(Storage.formatDate(item.createdAt))}</span>
              <button type="button" class="btn btn-secondary btn-sm view-detail-btn" data-id="${esc(
                item.id
              )}">
                View Details
              </button>
            </div>
          </article>
        `;
      })
      .join('');

    container.querySelectorAll('.view-detail-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        openDetailModal(btn.getAttribute('data-id'));
      });
    });
  }

  function setupTrackingControls() {
    const searchInput = document.getElementById('studentSearchInput');
    const filterButtons = document.querySelectorAll('.pill-btn[data-status-filter]');
    const resetDemoBtn = document.getElementById('studentResetDemoBtn');

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.searchQuery = searchInput.value.trim();
        renderComplaintsList();
      });
    }

    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        filterButtons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.statusFilter = btn.getAttribute('data-status-filter') || 'All';
        renderComplaintsList();
      });
    });

    if (resetDemoBtn) {
      resetDemoBtn.addEventListener('click', () => {
        Storage.resetSampleData();
        updateHeroStats();
        renderComplaintsList();
        showToast('Sample complaint data restored.');
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupNavigation();
    const clearImage = setupImageUpload();
    setupForm(clearImage);
    setupModal();
    setupTrackingControls();
    updateHeroStats();
    renderComplaintsList();
    Gemini.checkBackendStatus();
  });
})();
