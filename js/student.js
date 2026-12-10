/* ==========================================================================
   CampusFix — Student Portal Script
   ========================================================================== */

(function () {
  "use strict";

  const Store = window.CampusFixStore;
  const AI = window.CampusFixAI;
  if (!Store) return;

  let activeStatusFilter = "All";
  let pendingImageData = null;
  let pendingImageName = null;
  let lastSubmittedId = null;

  const form = document.getElementById("complaintForm");
  const categoryInput = document.getElementById("category");
  const departmentInput = document.getElementById("department");
  const buildingInput = document.getElementById("building");
  const roomNumberInput = document.getElementById("roomNumber");
  const descriptionInput = document.getElementById("description");
  const descCount = document.getElementById("descCount");

  const imageInput = document.getElementById("imageInput");
  const imagePreviewWrap = document.getElementById("imagePreviewWrap");
  const imagePreviewImg = document.getElementById("imagePreviewImg");
  const imagePreviewName = document.getElementById("imagePreviewName");
  const removeImageBtn = document.getElementById("removeImageBtn");

  const resetFormBtn = document.getElementById("resetFormBtn");
  const submitComplaintBtn = document.getElementById("submitComplaintBtn");
  const submissionSuccess = document.getElementById("submissionSuccess");
  const newComplaintId = document.getElementById("newComplaintId");
  const submissionMeta = document.getElementById("submissionMeta");
  const submissionAiSummary = document.getElementById("submissionAiSummary");
  const heroReportBtn = document.getElementById("heroReportBtn");

  const searchInput = document.getElementById("studentSearchInput");
  const statusButtons = document.querySelectorAll("[data-status-filter]");
  const complaintsList = document.getElementById("studentComplaintsList");
  const resetDemoBtn = document.getElementById("studentResetDemoBtn");

  const detailModal = document.getElementById("detailModal");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  const modalCloseBtn = document.getElementById("modalCloseBtn");

  function updateHeroStats() {
    const stats = Store.getStats();
    document.getElementById("heroStatTotal").textContent = stats.total;
    document.getElementById("heroStatSubmitted").textContent = stats.submitted;
    document.getElementById("heroStatProgress").textContent = stats.inProgress;
    document.getElementById("heroStatResolved").textContent = stats.resolved;
  }

  function setError(inputEl, errorId, message) {
    const el = document.getElementById(errorId);
    if (inputEl) {
      inputEl.classList.toggle("is-invalid", Boolean(message));
      inputEl.setAttribute("aria-invalid", message ? "true" : "false");
    }
    if (!el) return;
    if (message) {
      el.textContent = message;
      el.hidden = false;
    } else {
      el.textContent = "";
      el.hidden = true;
    }
  }

  function clearErrors() {
    setError(categoryInput, "categoryError", "");
    setError(departmentInput, "departmentError", "");
    setError(buildingInput, "buildingError", "");
    setError(roomNumberInput, "roomNumberError", "");
    setError(descriptionInput, "descriptionError", "");
  }

  function validateForm() {
    clearErrors();
    let firstInvalid = null;

    if (!categoryInput.value.trim()) {
      setError(categoryInput, "categoryError", "Please select an issue category.");
      firstInvalid = firstInvalid || categoryInput;
    }
    if (!departmentInput.value.trim()) {
      setError(departmentInput, "departmentError", "Please enter the department name.");
      firstInvalid = firstInvalid || departmentInput;
    }
    if (!buildingInput.value.trim()) {
      setError(buildingInput, "buildingError", "Please enter the building name.");
      firstInvalid = firstInvalid || buildingInput;
    }
    if (!roomNumberInput.value.trim()) {
      setError(roomNumberInput, "roomNumberError", "Please enter the room or lab number.");
      firstInvalid = firstInvalid || roomNumberInput;
    }
    const desc = descriptionInput.value.trim();
    if (desc.length < 10) {
      setError(
        descriptionInput,
        "descriptionError",
        "Please provide at least 10 characters describing the issue."
      );
      firstInvalid = firstInvalid || descriptionInput;
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return false;
    }
    return true;
  }

  function clearImagePreview() {
    pendingImageData = null;
    pendingImageName = null;
    imageInput.value = "";
    imagePreviewImg.src = "";
    imagePreviewName.textContent = "";
    imagePreviewWrap.hidden = true;
  }

  function getFilteredComplaints() {
    const query = searchInput.value.trim().toLowerCase();
    return Store.getComplaints().filter(function (item) {
      const matchesStatus =
        activeStatusFilter === "All" || item.status === activeStatusFilter;
      if (!matchesStatus) return false;

      if (!query) return true;
      const haystack = [
        item.id,
        item.category,
        item.department,
        item.building,
        item.roomNumber,
        item.description,
        item.status
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }

  function renderPriorityTag(item) {
    if (item.approvedPriority) {
      const label =
        item.priorityStatus === "Changed"
          ? "Priority: " + item.approvedPriority + " (Admin Set)"
          : "Priority: " + item.approvedPriority + " (Admin Approved)";
      return (
        '<span class="' +
        Store.getPriorityBadgeClass(item.approvedPriority) +
        '">' +
        Store.escapeHtml(label) +
        "</span>"
      );
    }

    if (item.aiSuggestedPriority) {
      return (
        '<span class="' +
        Store.getPriorityBadgeClass(item.aiSuggestedPriority) +
        '">' +
        Store.escapeHtml("AI Suggested Priority: " + item.aiSuggestedPriority) +
        "</span>"
      );
    }

    return '<span class="priority-badge priority-none">Priority: Pending Admin Review</span>';
  }

  function renderComplaints() {
    const items = getFilteredComplaints();

    if (items.length === 0) {
      complaintsList.innerHTML =
        '<div class="empty-state" style="grid-column: 1 / -1;">' +
        "<h3>No matching complaints found</h3>" +
        "<p>Try clearing your search filter or submit a new campus maintenance issue above.</p>" +
        '<button type="button" class="btn btn-secondary btn-sm" id="clearStudentSearchBtn">Show All Complaints</button>' +
        "</div>";

      const clearBtn = document.getElementById("clearStudentSearchBtn");
      if (clearBtn) {
        clearBtn.addEventListener("click", function () {
          searchInput.value = "";
          activeStatusFilter = "All";
          statusButtons.forEach(function (btn) {
            btn.classList.toggle("active", btn.dataset.statusFilter === "All");
          });
          renderComplaints();
        });
      }
      return;
    }

    complaintsList.innerHTML = items
      .map(function (item) {
        const isNew = lastSubmittedId === item.id;
        const attachmentBadge = item.imageData
          ? '<span class="attachment-badge attachment-badge--yes">Image Attached</span>'
          : '<span class="attachment-badge attachment-badge--no">No Image</span>';
        const newTag = isNew ? '<span class="new-tag">Just Submitted</span>' : "";
        const notePreview = item.adminNote
          ? '<p class="card-note-preview"><strong>Update:</strong> ' +
            Store.escapeHtml(item.adminNote) +
            "</p>"
          : "";
        const timestampLabel =
          item.updatedAt && item.updatedAt !== item.createdAt
            ? "Updated " + Store.formatDate(item.updatedAt)
            : "Submitted " + Store.formatDate(item.createdAt);
        const aiSummaryLine = item.aiSummary
          ? '<p class="card-note-preview" style="background-color: var(--grey-50); border-left-color: var(--grey-500);"><strong>AI Summary:</strong> ' +
            Store.escapeHtml(item.aiSummary) +
            "</p>"
          : "";
        return (
          '<article class="card complaint-card' +
          (isNew ? " is-new" : "") +
          '">' +
          '<div class="complaint-card-top">' +
          '<div><span class="complaint-id">' +
          Store.escapeHtml(item.id) +
          "</span>" +
          newTag +
          "</div>" +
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
          '<div>' +
          renderPriorityTag(item) +
          "</div>" +
          '<h3 class="complaint-location">' +
          Store.escapeHtml(item.building) +
          " — " +
          Store.escapeHtml(item.roomNumber) +
          "</h3>" +
          '<p class="complaint-dept">' +
          Store.escapeHtml(item.department) +
          "</p>" +
          '<p class="complaint-desc">' +
          Store.escapeHtml(item.description) +
          "</p>" +
          aiSummaryLine +
          notePreview +
          '<div class="complaint-meta-row">' +
          "<span>" +
          Store.escapeHtml(timestampLabel) +
          "</span>" +
          '<button type="button" class="btn btn-secondary btn-sm" data-view-id="' +
          Store.escapeHtml(item.id) +
          '">View Details</button>' +
          "</div>" +
          "</article>"
        );
      })
      .join("");
  }

  function openDetailModal(id) {
    const item = Store.getComplaints().find(function (entry) {
      return entry.id === id;
    });
    if (!item) return;

    modalTitle.textContent = "Complaint " + item.id;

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
        '" alt="Uploaded maintenance issue photo" />' +
        "</div>";
    }

    const adminNoteSection = item.adminNote
      ? '<div class="detail-section">' +
        "<h4>Maintenance Team Update</h4>" +
        '<div class="admin-note-box">' +
        Store.escapeHtml(item.adminNote) +
        "</div>" +
        "</div>"
      : "";

    const currentIdx = Store.STATUSES.indexOf(item.status);
    const stepperHtml =
      '<div class="status-stepper" aria-label="Complaint progress">' +
      Store.STATUSES.map(function (step, idx) {
        let cls = "status-step";
        if (idx < currentIdx) cls += " done";
        else if (idx === currentIdx) cls += " current";
        return '<div class="' + cls + '">' + Store.escapeHtml(step) + "</div>";
      }).join("") +
      "</div>";

    const aiSection = item.aiSummary
      ? '<div class="ai-insight-box">' +
        '<div class="ai-insight-header">' +
        '<span class="ai-chip">Gemini AI Triage</span>' +
        '<span class="ai-meta-note">' +
        (item.approvedPriority
          ? "Priority reviewed by administrator"
          : "AI priority suggestion awaiting administrator approval") +
        "</span>" +
        "</div>" +
        "<div><strong>AI Summary:</strong> " +
        Store.escapeHtml(item.aiSummary) +
        "</div>" +
        '<div style="margin-top: 6px; display: flex; gap: 10px; flex-wrap: wrap; align-items: center;">' +
        "<span><strong>AI Suggested Category:</strong> " +
        Store.escapeHtml(item.aiSuggestedCategory || "—") +
        "</span>" +
        renderPriorityTag(item) +
        "</div>" +
        "</div>"
      : '<div class="ai-insight-box" style="background-color: var(--grey-50); border-color: var(--grey-200);">' +
        '<div class="ai-insight-header">' +
        '<span class="ai-chip" style="background-color: var(--grey-500);">AI Analysis Unavailable</span>' +
        "</div>" +
        '<div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">' +
        renderPriorityTag(item) +
        "</div>" +
        "</div>";

    modalBody.innerHTML =
      stepperHtml +
      aiSection +
      '<div class="detail-grid">' +
      '<div><span class="detail-item-label">Status</span><span class="' +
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
      '<div><span class="detail-item-label">Building &amp; Room</span><span class="detail-item-value">' +
      Store.escapeHtml(item.building) +
      ", " +
      Store.escapeHtml(item.roomNumber) +
      "</span></div>" +
      '<div><span class="detail-item-label">Submitted On</span><span class="detail-item-value">' +
      Store.escapeHtml(Store.formatDate(item.createdAt)) +
      "</span></div>" +
      '<div><span class="detail-item-label">Last Updated</span><span class="detail-item-value">' +
      Store.escapeHtml(Store.formatDate(item.updatedAt)) +
      "</span></div>" +
      "</div>" +
      '<div class="detail-section">' +
      "<h4>Issue Description</h4>" +
      '<p class="detail-description">' +
      Store.escapeHtml(item.description) +
      "</p>" +
      "</div>" +
      adminNoteSection +
      imageSection;

    detailModal.hidden = false;
  }

  function closeModal() {
    detailModal.hidden = true;
  }

  function bindEvents() {
    Store.initMobileNav();

    if (heroReportBtn) {
      heroReportBtn.addEventListener("click", function () {
        setTimeout(function () {
          categoryInput.focus();
        }, 250);
      });
    }

    descriptionInput.addEventListener("input", function () {
      descCount.textContent = descriptionInput.value.length + " / 600";
      if (descriptionInput.value.trim().length >= 10) {
        setError(descriptionInput, "descriptionError", "");
      }
    });

    categoryInput.addEventListener("change", function () {
      if (categoryInput.value.trim()) setError(categoryInput, "categoryError", "");
    });
    departmentInput.addEventListener("input", function () {
      if (departmentInput.value.trim()) setError(departmentInput, "departmentError", "");
    });
    buildingInput.addEventListener("input", function () {
      if (buildingInput.value.trim()) setError(buildingInput, "buildingError", "");
    });
    roomNumberInput.addEventListener("input", function () {
      if (roomNumberInput.value.trim()) setError(roomNumberInput, "roomNumberError", "");
    });

    imageInput.addEventListener("change", function () {
      const file = imageInput.files && imageInput.files[0];
      if (!file) {
        clearImagePreview();
        return;
      }

      Store.compressImageFile(file)
        .then(function (dataUrl) {
          pendingImageData = dataUrl;
          pendingImageName = file.name;
          imagePreviewImg.src = dataUrl;
          imagePreviewName.textContent = file.name;
          imagePreviewWrap.hidden = false;
        })
        .catch(function (err) {
          clearImagePreview();
          Store.showToast(err.message || "Could not load selected image.");
        });
    });

    removeImageBtn.addEventListener("click", clearImagePreview);

    resetFormBtn.addEventListener("click", function () {
      form.reset();
      clearErrors();
      clearImagePreview();
      descCount.textContent = "0 / 600";
      submissionSuccess.hidden = true;
      if (submissionAiSummary) submissionAiSummary.hidden = true;
    });

    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (!validateForm()) {
        Store.showToast("Please complete all required fields.");
        return;
      }

      const payload = {
        category: categoryInput.value,
        department: departmentInput.value,
        building: buildingInput.value,
        roomNumber: roomNumberInput.value,
        description: descriptionInput.value,
        imageData: pendingImageData,
        imageName: pendingImageName
      };

      if (submitComplaintBtn) {
        submitComplaintBtn.disabled = true;
        submitComplaintBtn.textContent = "Analyzing & Submitting...";
      }

      try {
        const aiResult = AI
          ? await AI.analyzeComplaint(payload)
          : { aiAvailable: false, reason: "AI client unavailable." };

        const created = Store.addComplaint(
          Object.assign({}, payload, {
            aiAnalysis: aiResult.aiAvailable ? aiResult.analysis : null
          })
        );

        lastSubmittedId = created.id;
        form.reset();
        clearErrors();
        clearImagePreview();
        descCount.textContent = "0 / 600";

        newComplaintId.textContent = created.id;
        if (submissionMeta) {
          const attachmentText = created.imageData
            ? "Image attached" + (created.imageName ? " (" + created.imageName + ")" : "")
            : "No image attached";
          submissionMeta.textContent =
            "Submitted on " +
            Store.formatDate(created.createdAt) +
            " · " +
            attachmentText;
        }

        if (submissionAiSummary) {
          if (aiResult.aiAvailable && created.aiSummary) {
            submissionAiSummary.innerHTML =
              '<div class="ai-insight-header">' +
              '<span class="ai-chip">Gemini AI Suggestion</span>' +
              '<span class="ai-meta-note">Pending administrator approval</span>' +
              "</div>" +
              "<div><strong>AI Summary:</strong> " +
              Store.escapeHtml(created.aiSummary) +
              "</div>" +
              '<div style="margin-top: 6px; display: flex; gap: 10px; flex-wrap: wrap; align-items: center;">' +
              "<span><strong>AI Suggested Category:</strong> " +
              Store.escapeHtml(created.aiSuggestedCategory) +
              "</span>" +
              '<span class="' +
              Store.getPriorityBadgeClass(created.aiSuggestedPriority) +
              '">AI Suggested Priority: ' +
              Store.escapeHtml(created.aiSuggestedPriority) +
              "</span>" +
              "</div>";
          } else {
            submissionAiSummary.innerHTML =
              '<div class="ai-insight-header">' +
              '<span class="ai-chip" style="background-color: var(--grey-500);">AI Unavailable — Saved Normally</span>' +
              "</div>" +
              "<div>Your complaint was saved without AI triage (" +
              Store.escapeHtml(aiResult.reason || "offline") +
              "). An administrator will review and assign priority manually.</div>";
          }
          submissionAiSummary.hidden = false;
        }

        submissionSuccess.hidden = false;

        updateHeroStats();
        renderComplaints();
        Store.showToast("Complaint " + created.id + " submitted.");
      } catch (err) {
        Store.showToast(
          "Could not save complaint (browser storage limit may be full). Try a smaller image."
        );
      } finally {
        if (submitComplaintBtn) {
          submitComplaintBtn.disabled = false;
          submitComplaintBtn.textContent = "Submit Complaint";
        }
      }
    });

    searchInput.addEventListener("input", renderComplaints);

    statusButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        activeStatusFilter = button.dataset.statusFilter || "All";
        statusButtons.forEach(function (btn) {
          btn.classList.toggle("active", btn === button);
        });
        renderComplaints();
      });
    });

    complaintsList.addEventListener("click", function (event) {
      const btn = event.target.closest("[data-view-id]");
      if (btn) {
        openDetailModal(btn.dataset.viewId);
      }
    });

    resetDemoBtn.addEventListener("click", function () {
      Store.resetSampleData();
      updateHeroStats();
      renderComplaints();
      Store.showToast("Sample complaints restored.");
    });

    modalCloseBtn.addEventListener("click", closeModal);
    detailModal.addEventListener("click", function (event) {
      if (event.target === detailModal) {
        closeModal();
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !detailModal.hidden) {
        closeModal();
      }
    });

    window.addEventListener("storage", function (event) {
      if (event.key === Store.STORAGE_KEY) {
        updateHeroStats();
        renderComplaints();
      }
    });

    window.addEventListener("pageshow", function () {
      updateHeroStats();
      renderComplaints();
    });

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        updateHeroStats();
        renderComplaints();
      }
    });
  }

  bindEvents();
  updateHeroStats();
  renderComplaints();
  if (AI) {
    AI.updateRuntimeBanner(
      "runtimeStatusBanner",
      "runtimeBannerPill",
      "runtimeBannerText"
    );
  }
})();
