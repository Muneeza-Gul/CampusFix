(function () {
  'use strict';

  const Storage = window.CampusFixStorage;
  const Gemini = window.CampusFixGemini;

  const state = {
    view: 'table',
    search: '',
    category: 'All',
    building: 'All',
    status: 'All',
    priority: 'All',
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

  function renderPriorityCellHtml(item) {
    const esc = Storage.escapeHtml;
    if (item.priority) {
      const label =
        item.priorityStatus === 'Approved'
          ? 'Approved'
          : item.priorityStatus === 'Overridden'
          ? 'Admin Override'
          : 'Manual';
      return `
        <div class="priority-stack">
          <span class="badge ${priorityBadgeClass(item.priority)}">${esc(item.priority)}</span>
          <span class="meta-muted small-note">${esc(label)}</span>
        </div>
      `;
    }

    if (item.aiAnalysis && item.aiAnalysis.suggestedPriority) {
      return `
        <div class="priority-stack">
          <span class="badge ${priorityBadgeClass(
            item.aiAnalysis.suggestedPriority
          )}">AI: ${esc(item.aiAnalysis.suggestedPriority)}</span>
          <span class="needs-approval-tag">Needs Approval</span>
        </div>
      `;
    }

    return '<span class="badge badge-neutral">Unassigned</span>';
  }

  function updateStats(complaints) {
    const stats = Storage.getStats(complaints);
    const totalEl = document.getElementById('statTotal');
    const subEl = document.getElementById('statSubmitted');
    const progEl = document.getElementById('statProgress');
    const resEl = document.getElementById('statResolved');
    const rateEl = document.getElementById('statResolutionRate');

    if (totalEl) totalEl.textContent = String(stats.total);
    if (subEl) subEl.textContent = String(stats.submitted);
    if (progEl) progEl.textContent = String(stats.inProgress);
    if (resEl) resEl.textContent = String(stats.resolved);
    if (rateEl) rateEl.textContent = `${stats.resolutionRate}% completion rate`;
  }

  function populateBuildingFilter(complaints) {
    const select = document.getElementById('adminLocationFilter');
    if (!select) return;
    const current = select.value || 'All';
    const buildings = Array.from(
      new Set(complaints.map((c) => c.building).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    select.innerHTML =
      '<option value="All">All Buildings</option>' +
      buildings
        .map((b) => `<option value="${Storage.escapeHtml(b)}">${Storage.escapeHtml(b)}</option>`)
        .join('');

    select.value = buildings.includes(current) ? current : 'All';
    state.building = select.value;
  }

  function getFilteredComplaints(complaints) {
    const q = state.search.toLowerCase();
    return complaints.filter((item) => {
      if (state.category !== 'All' && item.category !== state.category) return false;
      if (state.building !== 'All' && item.building !== state.building) return false;
      if (state.status !== 'All' && item.status !== state.status) return false;

      if (state.priority !== 'All') {
        if (state.priority === 'Pending Review') {
          if (item.priority || !(item.aiAnalysis && item.aiAnalysis.suggestedPriority)) {
            return false;
          }
        } else if (state.priority === 'Unassigned') {
          if (item.priority || (item.aiAnalysis && item.aiAnalysis.suggestedPriority)) {
            return false;
          }
        } else {
          if (item.priority !== state.priority) return false;
        }
      }

      if (!q) return true;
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
      return hay.includes(q);
    });
  }

  function approvePriorityQuick(id) {
    const item = Storage.getComplaints().find((c) => c.id === id);
    if (!item || !item.aiAnalysis || !item.aiAnalysis.suggestedPriority) return;

    Storage.updateComplaint(id, {
      priority: item.aiAnalysis.suggestedPriority,
      priorityStatus: 'Approved',
      priorityApprovedAt: new Date().toISOString(),
    });
    renderAll();
    showToast(`Approved AI priority (${item.aiAnalysis.suggestedPriority}) for ${id}.`);
  }

  function openAdminModal(id) {
    const modal = document.getElementById('adminModal');
    const titleEl = document.getElementById('adminModalTitle');
    const bodyEl = document.getElementById('adminModalBody');
    if (!modal || !bodyEl) return;

    const item = Storage.getComplaints().find((c) => c.id === id);
    if (!item) return;

    const esc = Storage.escapeHtml;
    if (titleEl) titleEl.textContent = `Manage Complaint ${item.id}`;

    const aiSuggested = item.aiAnalysis ? item.aiAnalysis.suggestedPriority : '';
    const defaultSelectPriority = item.priority || aiSuggested || 'Normal';

    const aiBlock = item.aiAnalysis
      ? `
        <div class="ai-insight-box">
          <div class="ai-insight-header">
            <span class="ai-tag">Gemini AI Suggestion</span>
            <span class="meta-muted">${esc(Storage.formatDate(item.aiAnalysis.analyzedAt))}</span>
          </div>
          <p style="margin: 6px 0;"><strong>AI Summary:</strong> ${esc(item.aiAnalysis.summary)}</p>
          <p style="margin: 6px 0;"><strong>Suggested Category:</strong> ${esc(
            item.aiAnalysis.suggestedCategory
          )}</p>
          <p style="margin: 6px 0;">
            <strong>AI-Suggested Priority:</strong>
            <span class="badge ${priorityBadgeClass(aiSuggested)}">${esc(aiSuggested)}</span>
            <span class="meta-muted">(Requires admin approval or override below)</span>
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
      : '<p class="meta-muted">No AI analysis attached to this complaint.</p>';

    bodyEl.innerHTML = `
      <dl class="detail-list">
        <dt>Category</dt><dd>${esc(item.category)}</dd>
        <dt>Department</dt><dd>${esc(item.department)}</dd>
        <dt>Location</dt><dd>${esc(item.building)} — ${esc(item.roomNumber)}</dd>
        <dt>Submitted</dt><dd>${esc(Storage.formatDate(item.createdAt))}</dd>
      </dl>

      <div class="detail-block">
        <strong>Student Description</strong>
        <p>${esc(item.description)}</p>
      </div>

      ${aiBlock}

      ${
        item.imageData
          ? `<div class="detail-block"><strong>Photo Evidence</strong><img src="${item.imageData}" alt="Complaint evidence" class="modal-photo" /></div>`
          : ''
      }

      <form id="adminUpdateForm" class="admin-modal-form">
        <div class="form-grid">
          <div class="form-group">
            <label for="modalStatusSelect" class="form-label">Repair Status</label>
            <select id="modalStatusSelect" class="form-control">
              ${Storage.ALLOWED_STATUSES.map(
                (st) =>
                  `<option value="${esc(st)}" ${item.status === st ? 'selected' : ''}>${esc(
                    st
                  )}</option>`
              ).join('')}
            </select>
          </div>

          <div class="form-group">
            <label for="modalPrioritySelect" class="form-label">
              Approved Priority ${aiSuggested ? `(AI suggested: ${esc(aiSuggested)})` : ''}
            </label>
            <select id="modalPrioritySelect" class="form-control">
              ${Storage.ALLOWED_PRIORITIES.map(
                (pr) =>
                  `<option value="${esc(pr)}" ${
                    defaultSelectPriority === pr ? 'selected' : ''
                  }>${esc(pr)}</option>`
              ).join('')}
            </select>
          </div>

          <div class="form-group form-group-full">
            <label for="modalAdminNotes" class="form-label">Administrator Notes</label>
            <textarea id="modalAdminNotes" class="form-control" rows="3" placeholder="Technician assigned, parts ordered, or resolution details...">${esc(
              item.adminNotes || ''
            )}</textarea>
          </div>
        </div>

        <div class="modal-actions">
          ${
            aiSuggested && !item.priority
              ? `<button type="button" class="btn btn-secondary" id="modalQuickApproveBtn">Approve AI Priority (${esc(
                  aiSuggested
                )})</button>`
              : ''
          }
          <button type="submit" class="btn btn-primary">Save Decision</button>
        </div>
      </form>
    `;

    const quickBtn = document.getElementById('modalQuickApproveBtn');
    if (quickBtn) {
      quickBtn.addEventListener('click', () => {
        const statusVal = document.getElementById('modalStatusSelect').value;
        const notesVal = document.getElementById('modalAdminNotes').value.trim();
        Storage.updateComplaint(item.id, {
          status: statusVal,
          priority: aiSuggested,
          priorityStatus: 'Approved',
          priorityApprovedAt: new Date().toISOString(),
          adminNotes: notesVal,
        });
        modal.hidden = true;
        renderAll();
        showToast(`Approved AI priority (${aiSuggested}) for ${item.id}.`);
      });
    }

    const updateForm = document.getElementById('adminUpdateForm');
    updateForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const statusVal = document.getElementById('modalStatusSelect').value;
      const priorityVal = document.getElementById('modalPrioritySelect').value;
      const notesVal = document.getElementById('modalAdminNotes').value.trim();

      let priorityStatus = 'Manual';
      if (aiSuggested) {
        priorityStatus = priorityVal === aiSuggested ? 'Approved' : 'Overridden';
      }

      Storage.updateComplaint(item.id, {
        status: statusVal,
        priority: priorityVal,
        priorityStatus,
        priorityApprovedAt: new Date().toISOString(),
        adminNotes: notesVal,
      });

      modal.hidden = true;
      renderAll();
      showToast(`Updated ${item.id} (${statusVal}, ${priorityVal} priority).`);
    });

    modal.hidden = false;
  }

  function renderTableView(items, container) {
    const esc = Storage.escapeHtml;
    container.innerHTML = `
      <div class="card table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Issue &amp; Summary</th>
              <th>Location</th>
              <th>Status</th>
              <th>Priority</th>
              <th>Submitted</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map((item) => {
                const summary =
                  item.aiAnalysis && item.aiAnalysis.summary
                    ? `<div class="table-ai-summary"><span class="ai-tag-inline">AI</span> ${esc(
                        item.aiAnalysis.summary
                      )}</div>`
                    : `<div class="table-desc-snippet">${esc(item.description)}</div>`;

                const needsQuickApprove =
                  !item.priority && item.aiAnalysis && item.aiAnalysis.suggestedPriority;

                return `
                  <tr>
                    <td><strong>${esc(item.id)}</strong></td>
                    <td>
                      <div class="table-cat">${esc(item.category)}</div>
                      ${summary}
                    </td>
                    <td>
                      <div>${esc(item.building)}</div>
                      <div class="meta-muted">${esc(item.roomNumber)} • ${esc(
                  item.department
                )}</div>
                    </td>
                    <td><span class="badge ${statusBadgeClass(item.status)}">${esc(
                  item.status
                )}</span></td>
                    <td>${renderPriorityCellHtml(item)}</td>
                    <td class="meta-muted">${esc(Storage.formatDate(item.createdAt))}</td>
                    <td>
                      <div class="table-actions">
                        <button type="button" class="btn btn-primary btn-sm manage-btn" data-id="${esc(
                          item.id
                        )}">Review</button>
                        ${
                          needsQuickApprove
                            ? `<button type="button" class="btn btn-secondary btn-sm approve-btn" data-id="${esc(
                                item.id
                              )}">Approve AI</button>`
                            : ''
                        }
                      </div>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderCardsView(items, container) {
    const esc = Storage.escapeHtml;
    container.innerHTML = `
      <div class="admin-cards-grid">
        ${items
          .map((item) => {
            const needsQuickApprove =
              !item.priority && item.aiAnalysis && item.aiAnalysis.suggestedPriority;

            return `
              <article class="card complaint-card">
                <div class="complaint-card-top">
                  <span class="complaint-id">${esc(item.id)}</span>
                  <span class="badge ${statusBadgeClass(item.status)}">${esc(item.status)}</span>
                </div>
                <h3 class="complaint-card-title">${esc(item.category)}</h3>
                <p class="complaint-card-loc">${esc(item.building)} • ${esc(
              item.roomNumber
            )} (${esc(item.department)})</p>
                ${
                  item.aiAnalysis && item.aiAnalysis.summary
                    ? `<p class="card-ai-summary"><span class="ai-tag-inline">AI Summary</span> ${esc(
                        item.aiAnalysis.summary
                      )}</p>`
                    : ''
                }
                <p class="complaint-card-desc">${esc(item.description)}</p>
                <div class="complaint-card-priority">${renderPriorityCellHtml(item)}</div>
                <div class="complaint-card-foot">
                  <span class="meta-muted">${esc(Storage.formatDate(item.createdAt))}</span>
                  <div class="table-actions">
                    ${
                      needsQuickApprove
                        ? `<button type="button" class="btn btn-secondary btn-sm approve-btn" data-id="${esc(
                            item.id
                          )}">Approve AI</button>`
                        : ''
                    }
                    <button type="button" class="btn btn-primary btn-sm manage-btn" data-id="${esc(
                      item.id
                    )}">Review</button>
                  </div>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderAll() {
    const allComplaints = Storage.getComplaints();
    updateStats(allComplaints);
    populateBuildingFilter(allComplaints);

    const filtered = getFilteredComplaints(allComplaints);
    const countEl = document.getElementById('resultsCount');
    if (countEl) {
      countEl.textContent = `Showing ${filtered.length} of ${allComplaints.length} complaint${
        allComplaints.length === 1 ? '' : 's'
      }`;
    }

    const container = document.getElementById('adminComplaintsContainer');
    if (!container) return;

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="card empty-state">
          <h3>No complaints match the active filters</h3>
          <p>Try adjusting your search or filter selections above.</p>
        </div>
      `;
      return;
    }

    if (state.view === 'cards') {
      renderCardsView(filtered, container);
    } else {
      renderTableView(filtered, container);
    }

    container.querySelectorAll('.manage-btn').forEach((btn) => {
      btn.addEventListener('click', () => openAdminModal(btn.getAttribute('data-id')));
    });
    container.querySelectorAll('.approve-btn').forEach((btn) => {
      btn.addEventListener('click', () => approvePriorityQuick(btn.getAttribute('data-id')));
    });
  }

  function setupControls() {
    const searchEl = document.getElementById('adminSearchInput');
    const catEl = document.getElementById('adminCategoryFilter');
    const locEl = document.getElementById('adminLocationFilter');
    const statusEl = document.getElementById('adminStatusFilter');
    const priorityEl = document.getElementById('adminPriorityFilter');
    const clearBtn = document.getElementById('clearFiltersBtn');
    const viewTableBtn = document.getElementById('viewTableBtn');
    const viewCardsBtn = document.getElementById('viewCardsBtn');
    const resetDemoBtn = document.getElementById('adminResetDemoBtn');

    if (searchEl) {
      searchEl.addEventListener('input', () => {
        state.search = searchEl.value.trim();
        renderAll();
      });
    }

    if (catEl) {
      catEl.addEventListener('change', () => {
        state.category = catEl.value;
        renderAll();
      });
    }

    if (locEl) {
      locEl.addEventListener('change', () => {
        state.building = locEl.value;
        renderAll();
      });
    }

    if (statusEl) {
      statusEl.addEventListener('change', () => {
        state.status = statusEl.value;
        renderAll();
      });
    }

    if (priorityEl) {
      priorityEl.addEventListener('change', () => {
        state.priority = priorityEl.value;
        renderAll();
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.search = '';
        state.category = 'All';
        state.building = 'All';
        state.status = 'All';
        state.priority = 'All';
        if (searchEl) searchEl.value = '';
        if (catEl) catEl.value = 'All';
        if (locEl) locEl.value = 'All';
        if (statusEl) statusEl.value = 'All';
        if (priorityEl) priorityEl.value = 'All';
        renderAll();
      });
    }

    if (viewTableBtn && viewCardsBtn) {
      viewTableBtn.addEventListener('click', () => {
        state.view = 'table';
        viewTableBtn.classList.add('active');
        viewCardsBtn.classList.remove('active');
        renderAll();
      });
      viewCardsBtn.addEventListener('click', () => {
        state.view = 'cards';
        viewCardsBtn.classList.add('active');
        viewTableBtn.classList.remove('active');
        renderAll();
      });
    }

    if (resetDemoBtn) {
      resetDemoBtn.addEventListener('click', () => {
        Storage.resetSampleData();
        renderAll();
        showToast('Sample complaint data restored.');
      });
    }
  }

  function setupModal() {
    const modal = document.getElementById('adminModal');
    const closeBtn = document.getElementById('adminModalCloseBtn');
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

  document.addEventListener('DOMContentLoaded', () => {
    setupNavigation();
    setupControls();
    setupModal();
    renderAll();
    Gemini.checkBackendStatus();
  });
})();
