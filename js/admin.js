/* ==========================================================================
   CampusFix — Administrator Dashboard Script
   ========================================================================== */

(function () {
  "use strict";

  const Store = window.CampusFixStore;
  const AI = window.CampusFixAI;
  if (!Store) return;

  let currentView = "table";
  let activeModalComplaintId = null;

  const statTotal = document.getElementById("statTotal");
  const statSubmitted = document.getElementById("statSubmitted");
  const statProgress = document.getElementById("statProgress");
  const statResolved = document.getElementById("statResolved");
  const statResolutionRate = document.getElementById("statResolutionRate");

  const searchInput = document.getElementById("adminSearchInput");
  const categoryFilter = document.getElementById("adminCategoryFilter");
  const locationFilter = document.getElementById("adminLocationFilter");
  const statusFilter = document.getElementById("adminStatusFilter");
  const priorityFilter = document.getElementById("adminPriorityFilter");
  const clearFiltersBtn = document.getElementById("clearFiltersBtn");
  const resetDemoBtn = document.getElementById("adminResetDemoBtn");

  const resultsCount = document.getElementById("resultsCount");
  const viewTableBtn = document.getElementById("viewTableBtn");
  const viewCardsBtn = document.getElementById("viewCardsBtn");
  const complaintsContainer = document.getElementById("adminComplaintsContainer");

  const adminModal = document.getElementById("adminModal");
  const adminModalTitle = document.getElementById("adminModalTitle");
  const adminModalBody = document.getElementById("adminModalBody");
  const adminModalCloseBtn = document.getElementById("adminModalCloseBtn");

  function renderStats() {
    const stats = Store.getStats();
    statTotal.textContent = stats.total;
    statSubmitted.textContent = stats.submitted;
    statProgress.textContent = stats.inProgress;
    statResolved.textContent = stats.resolved;

    const rate =
      stats.total > 0 ? Math.round((stats.resolved / stats.total) * 100) : 0;
    statResolutionRate.textContent = rate + "% completion rate";
  }

  function populateLocationFilter() {
    const previousValue = locationFilter.value || "All";
    const buildingsSet = new Set();

    Store.getComplaints().forEach(function (item) {
      if (item.building) {
        buildingsSet.add(item.building);
      }
    });

    const buildings = Array.from(buildingsSet).sort();
    locationFilter.innerHTML =
      '<option value="All">All Buildings</option>' +
      buildings
        .map(function (building) {
          return (
            '<option value="' +
            Store.escapeHtml(building) +
            '">' +
            Store.escapeHtml(building) +
            "</option>"
          );
        })
        .join("");

    if (buildings.includes(previousValue)) {
      locationFilter.value = previousValue;
    } else {
      locationFilter.value = "All";
    }
  }

  function getFilteredComplaints() {
    const query = searchInput.value.trim().toLowerCase();
    const category = categoryFilter.value;
    const location = locationFilter.value;
    const status = statusFilter.value;
    const priority = priorityFilter ? priorityFilter.value : "All";

    return Store.getComplaints().filter(function (item) {
      if (category !== "All" && item.category !== category) return false;
      if (location !== "All" && item.building !== location) return false;
      if (status !== "All" && item.status !== status) return false;

      if (priority !== "All") {
        if (priority === "Pending Review") {
          if (item.priorityStatus !== "Pending Review") return false;
        } else if (priority === "Unassigned") {
          if (item.approvedPriority || item.aiSuggestedPriority) return false;
        } else {
          const effective = item.approvedPriority || item.aiSuggestedPriority;
          if (effective !== priority) return false;
        }
      }

      if (!query) return true;
      const haystack = [
        item.id,
        item.category,
        item.department,
        item.building,
        item.roomNumber,
        item.description,
        item.aiSummary || "",
        item.aiSuggestedPriority || "",
        item.approvedPriority || "",
        item.adminNote || ""
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }

  function buildStatusOptions(currentStatus) {
    return Store.STATUSES.map(function (status) {
      const selected = status === currentStatus ? " selected" : "";
      return (
        '<option value="' +
        Store.escapeHtml(status) +
        '"' +
        selected +
        ">" +
        Store.escapeHtml(status) +
        "</option>"
      );
    }).join("");
  }

  function renderPriorityCell(item) {
    if (item.approvedPriority) {
      let subtext = "Admin Approved";
      if (item.priorityStatus === "Changed") {
        subtext = item.aiSuggestedPriority
          ? "Admin Set (AI: " + item.aiSuggestedPriority + ")"
          : "Admin Set";
      }
      return (
        '<div class="priority-cell">' +
        '<span class="' +
        Store.getPriorityBadgeClass(item.approvedPriority) +
        '">' +
        Store.escapeHtml(item.approvedPriority) +
        "</span>" +
        '<span class="priority-subtext">' +
        Store.escapeHtml(subtext) +
        "</span>" +
        "</div>"
      );
    }

    if (item.aiSuggestedPriority) {
      return (
        '<div class="priority-cell">' +
        '<span class="' +
        Store.getPriorityBadgeClass(item.aiSuggestedPriority) +
        '">AI Suggested: ' +
        Store.escapeHtml(item.aiSuggestedPriority) +
        "</span>" +
        '<div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">' +
        '<span class="priority-subtext">Needs Approval</span>' +
        '<button type="button" class="btn-approve-inline" data-approve-priority="' +
        Store.escapeHtml(item.id) +
        '">Approve</button>' +
        "</div>" +
        "</div>"
      );
    }

    return (
      '<div class="priority-cell">' +
      '<span class="priority-badge priority-none">Unassigned</span>' +
      '<span class="priority-subtext">Set in Details</span>' +
      "</div>"
    );
  }

  function renderTableView(items) {
    const rows = items
      .map(function (item) {
        const attachmentBadge = item.imageData
          ? '<span class="attachment-badge attachment-badge--yes">Image Attached</span>'
          : '<span class="attachment-badge attachment-badge--no">No Image</span>';
        const summaryLine = item.aiSummary
          ? '<div class="table-location-sub" title="' +
            Store.escapeHtml(item.aiSummary) +
            '"><strong>AI:</strong> ' +
            Store.escapeHtml(item.aiSummary) +
            "</div>"
          : "";
        return (
          "<tr>" +
          '<td><span class="table-id">' +
          Store.escapeHtml(item.id) +
          "</span></td>" +
          '<td><span class="category-tag">' +
          Store.escapeHtml(item.category) +
          "</span></td>" +
          "<td>" +
          '<div class="table-location-main">' +
          Store.escapeHtml(item.building) +
          " &middot; " +
          Store.escapeHtml(item.roomNumber) +
          "</div>" +
          '<div class="table-location-sub">' +
          Store.escapeHtml(item.department) +
          "</div>" +
          "</td>" +
          '<td><div class="table-desc-snippet" title="' +
          Store.escapeHtml(item.description) +
          '">' +
          Store.escapeHtml(item.description) +
          "</div>" +
          summaryLine +
          "</td>" +
          "<td>" +
          renderPriorityCell(item) +
          "</td>" +
          "<td>" +
          attachmentBadge +
          "</td>" +
          "<td>" +
          Store.escapeHtml(Store.formatDate(item.createdAt)) +
          "</td>" +
          "<td>" +
          '<span class="' +
          Store.getStatusBadgeClass(item.status) +
          '">' +
          Store.escapeHtml(item.status) +
          "</span>" +
          "</td>" +
          "<td>" +
          '<div class="table-actions">' +
          '<select class="status-select" aria-label="Update status for ' +
          Store.escapeHtml(item.id) +
          '" data-inline-status="' +
          Store.escapeHtml(item.id) +
          '">' +
          buildStatusOptions(item.status) +
          "</select>" +
          '<button type="button" class="btn btn-secondary btn-sm" data-open-id="' +
          Store.escapeHtml(item.id) +
          '">Details</button>' +
          "</div>" +
          "</td>" +
          "</tr>"
        );
      })
      .join("");

    complaintsContainer.innerHTML =
      '<div class="card table-wrap">' +
      '<table class="complaints-table">' +
      "<thead>" +
      "<tr>" +
      "<th>ID</th>" +
      "<th>Category</th>" +
      "<th>Location</th>" +
      "<th>Description &amp; AI Summary</th>" +
      "<th>Priority</th>" +
      "<th>Attachment</th>" +
      "<th>Submitted</th>" +
      "<th>Status</th>" +
      "<th>Manage</th>" +
      "</tr>" +
      "</thead>" +
      "<tbody>" +
      rows +
      "</tbody>" +
      "</table>" +
      "</div>";
  }

  function renderCardsView(items) {
    const cards = items
      .map(function (item) {
        const attachmentBadge = item.imageData
          ? '<span class="attachment-badge attachment-badge--yes">Image Attached</span>'
          : '<span class="attachment-badge attachment-badge--no">No Image</span>';
        const aiSummaryBox = item.aiSummary
          ? '<p class="card-note-preview" style="margin: 0; padding: 8px 10px; background: var(--grey-50); border-left: 3px solid var(--green-700); border-radius: 4px; font-size: 0.82rem;"><strong>AI Summary:</strong> ' +
            Store.escapeHtml(item.aiSummary) +
            "</p>"
          : "";
        return (
          '<article class="card admin-card">' +
          '<div class="admin-card-header">' +
          '<span class="table-id">' +
          Store.escapeHtml(item.id) +
          "</span>" +
          '<span class="' +
          Store.getStatusBadgeClass(item.status) +
          '">' +
          Store.escapeHtml(item.status) +
          "</span>" +
          "</div>" +
          '<div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">' +
          '<span class="category-tag">' +
          Store.escapeHtml(item.category) +
          "</span>" +
          attachmentBadge +
          "</div>" +
          "<div>" +
          renderPriorityCell(item) +
          "</div>" +
          '<h3 class="admin-card-title">' +
          Store.escapeHtml(item.building) +
          " — " +
          Store.escapeHtml(item.roomNumber) +
          "</h3>" +
          '<p class="admin-card-sub">' +
          Store.escapeHtml(item.department) +
          " &middot; " +
          Store.escapeHtml(Store.formatDate(item.createdAt)) +
          "</p>" +
          '<p class="admin-card-desc">' +
          Store.escapeHtml(item.description) +
          "</p>" +
          aiSummaryBox +
          '<div class="admin-card-controls">' +
          '<select class="status-select" aria-label="Update status for ' +
          Store.escapeHtml(item.id) +
          '" data-inline-status="' +
          Store.escapeHtml(item.id) +
          '">' +
          buildStatusOptions(item.status) +
          "</select>" +
          '<button type="button" class="btn btn-secondary btn-sm" data-open-id="' +
          Store.escapeHtml(item.id) +
          '">View Details</button>' +
          "</div>" +
          "</article>"
        );
      })
      .join("");

    complaintsContainer.innerHTML =
      '<div class="admin-cards-grid">' + cards + "</div>";
  }

  function renderComplaints() {
    const items = getFilteredComplaints();
    const total = Store.getComplaints().length;
    resultsCount.textContent =
      "Showing " +
      items.length +
      " of " +
      total +
      (total === 1 ? " complaint" : " complaints");

    if (items.length === 0) {
      complaintsContainer.innerHTML =
        '<div class="empty-state">' +
        "<h3>No complaints match these filters</h3>" +
        "<p>Adjust your search, category, location, or status filters to see more results.</p>" +
        '<button type="button" class="btn btn-secondary btn-sm" id="emptyClearBtn">Reset Filters</button>' +
        "</div>";

      const emptyBtn = document.getElementById("emptyClearBtn");
      if (emptyBtn) {
        emptyBtn.addEventListener("click", resetFilters);
      }
      return;
    }

    if (currentView === "cards") {
      renderCardsView(items);
    } else {
      renderTableView(items);
    }
  }

  function resetFilters() {
    searchInput.value = "";
    categoryFilter.value = "All";
    locationFilter.value = "All";
    statusFilter.value = "All";
    if (priorityFilter) priorityFilter.value = "All";
    renderComplaints();
  }

  function refreshAll() {
    renderStats();
    populateLocationFilter();
    renderComplaints();
  }

  function openAdminModal(id) {
    const item = Store.getComplaints().find(function (entry) {
      return entry.id === id;
    });
    if (!item) return;

    activeModalComplaintId = id;
    adminModalTitle.textContent = "Manage Complaint " + item.id;

    let imageSection =
      '<div class="detail-section">' +
      "<h4>Image Attachment</h4>" +
      '<span class="attachment-badge attachment-badge--no">No Image Attached</span>' +
      "</div>";

    if (item.imageData) {
      const fileLabel = item.imageName
        ? " (" + Store.escapeHtml(item.imageName) + ")"
        : "";
      imageSection =
        '<div class="detail-section">' +
        "<h4>Attached Photo" +
        fileLabel +
        "</h4>" +
        '<img class="detail-image" src="' +
        item.imageData +
        '" alt="Complaint photo evidence" />' +
        "</div>";
    }

    adminModalBody.innerHTML =
      '<div class="detail-grid">' +
      '<div><span class="detail-item-label">Current Status</span><span class="' +
      Store.getStatusBadgeClass(item.status) +
      '">' +
      Store.escapeHtml(item.status) +
      "</span></div>" +
      '<div><span class="detail-item-label">Category</span><span class="detail-item-value">' +
      Store.escapeHtml(item.category) +
      "</span></div>" +
      '<div><span class="detail-item-label">Department</span><span class="detail-item-value">' +
      Store.escapeHtml(item.department) +
      "</span></div>" +
      '<div><span class="detail-item-label">Location</span><span class="detail-item-value">' +
      Store.escapeHtml(item.building) +
      ", " +
      Store.escapeHtml(item.roomNumber) +
      "</span></div>" +
      '<div><span class="detail-item-label">Submitted</span><span class="detail-item-value">' +
      Store.escapeHtml(Store.formatDate(item.createdAt)) +
      "</span></div>" +
      '<div><span class="detail-item-label">Last Updated</span><span class="detail-item-value">' +
      Store.escapeHtml(Store.formatDate(item.updatedAt)) +
      "</span></div>" +
      "</div>" +
      '<div class="detail-section">' +
      "<h4>Description</h4>" +
      '<p class="detail-description">' +
      Store.escapeHtml(item.description) +
      "</p>" +
      "</div>" +
      imageSection +
      '<form id="modalUpdateForm" class="modal-update-panel">' +
      '<div class="modal-update-row">' +
      '<div class="filter-field">' +
      '<label for="modalStatusSelect">Update Status</label>' +
      '<select id="modalStatusSelect" class="filter-input">' +
      buildStatusOptions(item.status) +
      "</select>" +
      "</div>" +
      "</div>" +
      '<div class="filter-field">' +
      '<label for="modalAdminNote">Maintenance Note (visible to students)</label>' +
      '<textarea id="modalAdminNote" class="filter-input" rows="3" placeholder="e.g., Technician assigned for 2:00 PM inspection...">' +
      Store.escapeHtml(item.adminNote || "") +
      "</textarea>" +
      "</div>" +
      '<div style="display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap;">' +
      '<button type="button" class="btn btn-danger-soft btn-sm" id="modalDeleteBtn">Delete Complaint</button>' +
      '<div style="display: flex; gap: 10px;">' +
      '<button type="button" class="btn btn-secondary" id="modalCancelBtn">Cancel</button>' +
      '<button type="submit" class="btn btn-primary">Save Changes</button>' +
      "</div>" +
      "</div>" +
      "</form>";

    const updateForm = document.getElementById("modalUpdateForm");
    const cancelBtn = document.getElementById("modalCancelBtn");
    const deleteBtn = document.getElementById("modalDeleteBtn");

    updateForm.addEventListener("submit", function (event) {
      event.preventDefault();
      const targetId = activeModalComplaintId;
      const nextStatus = document.getElementById("modalStatusSelect").value;
      const nextNote = document.getElementById("modalAdminNote").value.trim();

      Store.updateComplaint(targetId, {
        status: nextStatus,
        adminNote: nextNote
      });

      closeAdminModal();
      refreshAll();
      Store.showToast("Updated " + targetId + " to " + nextStatus + ".");
    });

    cancelBtn.addEventListener("click", closeAdminModal);

    deleteBtn.addEventListener("click", function () {
      const targetId = activeModalComplaintId;
      Store.deleteComplaint(targetId);
      closeAdminModal();
      refreshAll();
      Store.showToast("Removed complaint " + targetId + ".");
    });

    adminModal.hidden = false;
  }

  function closeAdminModal() {
    activeModalComplaintId = null;
    adminModal.hidden = true;
  }

  function bindEvents() {
    Store.initMobileNav();

    searchInput.addEventListener("input", renderComplaints);
    categoryFilter.addEventListener("change", renderComplaints);
    locationFilter.addEventListener("change", renderComplaints);
    statusFilter.addEventListener("change", renderComplaints);
    clearFiltersBtn.addEventListener("click", resetFilters);

    viewTableBtn.addEventListener("click", function () {
      currentView = "table";
      viewTableBtn.classList.add("active");
      viewCardsBtn.classList.remove("active");
      renderComplaints();
    });

    viewCardsBtn.addEventListener("click", function () {
      currentView = "cards";
      viewCardsBtn.classList.add("active");
      viewTableBtn.classList.remove("active");
      renderComplaints();
    });

    complaintsContainer.addEventListener("change", function (event) {
      const select = event.target.closest("[data-inline-status]");
      if (!select) return;
      const id = select.dataset.inlineStatus;
      const nextStatus = select.value;
      Store.updateComplaint(id, { status: nextStatus });
      refreshAll();
      Store.showToast("Complaint " + id + " marked as " + nextStatus + ".");
    });

    complaintsContainer.addEventListener("click", function (event) {
      const btn = event.target.closest("[data-open-id]");
      if (btn) {
        openAdminModal(btn.dataset.openId);
      }
    });

    resetDemoBtn.addEventListener("click", function () {
      Store.resetSampleData();
      resetFilters();
      refreshAll();
      Store.showToast("Sample complaints restored.");
    });

    adminModalCloseBtn.addEventListener("click", closeAdminModal);
    adminModal.addEventListener("click", function (event) {
      if (event.target === adminModal) {
        closeAdminModal();
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !adminModal.hidden) {
        closeAdminModal();
      }
    });

    window.addEventListener("storage", function (event) {
      if (event.key === Store.STORAGE_KEY) {
        refreshAll();
      }
    });

    window.addEventListener("pageshow", refreshAll);

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        refreshAll();
      }
    });
  }

  bindEvents();
  refreshAll();
})();
