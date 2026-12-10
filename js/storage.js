/* ==========================================================================
   CampusFix — Shared Client-Side Storage & Utilities
   Note: Stores data in browser localStorage for frontend demonstration only.
   ========================================================================== */

(function (global) {
  "use strict";

  const STORAGE_KEY = "campusfix_complaints_v1";
  const COUNTER_KEY = "campusfix_id_counter_v1";

  const CATEGORIES = [
    "Electrical",
    "Plumbing",
    "Cleanliness",
    "Furniture",
    "Laboratory Equipment",
    "Classroom Equipment",
    "Other"
  ];

  const STATUSES = ["Submitted", "In Progress", "Resolved"];
  const PRIORITIES = ["Low", "Normal", "High", "Urgent"];
  const PRIORITY_STATUSES = [
    "Pending Review",
    "Approved",
    "Changed",
    "Not Analyzed"
  ];

  const SAMPLE_COMPLAINTS = [
    {
      id: "CF-1006",
      category: "Laboratory Equipment",
      department: "Chemistry",
      building: "Science Block A",
      roomNumber: "Lab 304",
      description:
        "Fume hood #2 exhaust fan is making a loud rattling noise and airflow warning indicator stays red during operation.",
      imageData: null,
      imageName: null,
      status: "Submitted",
      adminNote: "",
      aiStatus: "Analyzed",
      aiSuggestedCategory: "Laboratory Equipment",
      aiSummary: "Fume hood #2 in Science Block A Lab 304 has a rattling fan and active airflow warning.",
      aiSuggestedPriority: "Urgent",
      approvedPriority: null,
      priorityStatus: "Pending Review",
      createdAt: "2026-12-09T14:20:00.000Z",
      updatedAt: "2026-12-09T14:20:00.000Z"
    },
    {
      id: "CF-1005",
      category: "Electrical",
      department: "Computer Science",
      building: "Engineering Wing",
      roomNumber: "Lab 204",
      description:
        "Two power sockets on the back row bench are completely dead, and the overhead fluorescent tube near the door flickers continuously.",
      imageData: null,
      imageName: null,
      status: "In Progress",
      adminNote: "Campus electrician assigned; replacement ballast ordered.",
      aiStatus: "Analyzed",
      aiSuggestedCategory: "Electrical",
      aiSummary: "Two dead bench outlets and flickering overhead light in Engineering Wing Lab 204.",
      aiSuggestedPriority: "High",
      approvedPriority: "High",
      priorityStatus: "Approved",
      createdAt: "2026-12-08T10:15:00.000Z",
      updatedAt: "2026-12-09T09:05:00.000Z"
    },
    {
      id: "CF-1004",
      category: "Classroom Equipment",
      department: "Business Administration",
      building: "North Lecture Complex",
      roomNumber: "Room 108",
      description:
        "Ceiling-mounted HDMI projector turns off automatically after 5 minutes and shows a 'Lamp Overheating' warning.",
      imageData: null,
      imageName: null,
      status: "Submitted",
      adminNote: "",
      aiStatus: "Analyzed",
      aiSuggestedCategory: "Classroom Equipment",
      aiSummary: "Lecture projector in Room 108 shuts down after 5 minutes with a lamp overheating warning.",
      aiSuggestedPriority: "Normal",
      approvedPriority: null,
      priorityStatus: "Pending Review",
      createdAt: "2026-12-08T08:40:00.000Z",
      updatedAt: "2026-12-08T08:40:00.000Z"
    },
    {
      id: "CF-1003",
      category: "Plumbing",
      department: "Central Library",
      building: "Main Library",
      roomNumber: "2nd Floor Washroom",
      description:
        "Sink faucet on the left side is leaking steadily from the base, leaving water pooled across the countertop.",
      imageData: null,
      imageName: null,
      status: "In Progress",
      adminNote: "Plumber shut off valve temporarily; replacing gasket today.",
      aiStatus: "Analyzed",
      aiSuggestedCategory: "Plumbing",
      aiSummary: "Leaking sink faucet base pooling water on Main Library 2nd floor washroom counter.",
      aiSuggestedPriority: "Normal",
      approvedPriority: "High",
      priorityStatus: "Changed",
      createdAt: "2026-12-07T16:05:00.000Z",
      updatedAt: "2026-12-08T11:30:00.000Z"
    },
    {
      id: "CF-1002",
      category: "Furniture",
      department: "Humanities",
      building: "Humanities Hall",
      roomNumber: "Room 215",
      description:
        "Four student desk chairs in the third row have loose tablet-arm hinges and wobble heavily when used.",
      imageData: null,
      imageName: null,
      status: "Resolved",
      adminNote: "All four tablet-arm brackets tightened and damaged screws replaced.",
      aiStatus: "Analyzed",
      aiSuggestedCategory: "Furniture",
      aiSummary: "Four student desk chairs in Humanities Hall Room 215 have loose, wobbling tablet arms.",
      aiSuggestedPriority: "Low",
      approvedPriority: "Low",
      priorityStatus: "Approved",
      createdAt: "2026-12-05T11:10:00.000Z",
      updatedAt: "2026-12-06T15:45:00.000Z"
    },
    {
      id: "CF-1001",
      category: "Cleanliness",
      department: "Student Affairs",
      building: "Student Center",
      roomNumber: "Study Lounge B",
      description:
        "Overflowing recycling bins and coffee spill near the west study tables need cleaning before evening group sessions.",
      imageData: null,
      imageName: null,
      status: "Resolved",
      adminNote: "Custodial team sanitized the area and emptied all bins.",
      aiStatus: "Unavailable",
      aiSuggestedCategory: null,
      aiSummary: "",
      aiSuggestedPriority: null,
      approvedPriority: "Low",
      priorityStatus: "Changed",
      createdAt: "2026-12-04T09:00:00.000Z",
      updatedAt: "2026-12-04T13:20:00.000Z"
    }
  ];

  function cloneSamples() {
    return SAMPLE_COMPLAINTS.map(function (item) {
      return Object.assign({}, item);
    });
  }

  function normalizeStatus(status) {
    return STATUSES.includes(status) ? status : "Submitted";
  }

  function normalizePriority(priority) {
    return PRIORITIES.includes(priority) ? priority : null;
  }

  function normalizePriorityStatus(priorityStatus) {
    return PRIORITY_STATUSES.includes(priorityStatus)
      ? priorityStatus
      : "Not Analyzed";
  }

  function ensureSeeded() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = cloneSamples();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        const seeded = cloneSamples();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      return parsed.map(function (item) {
        const aiPriority = normalizePriority(item && item.aiSuggestedPriority);
        const approvedPriority = normalizePriority(item && item.approvedPriority);
        let pStatus = normalizePriorityStatus(item && item.priorityStatus);
        if (approvedPriority && pStatus === "Not Analyzed") {
          pStatus = aiPriority === approvedPriority ? "Approved" : "Changed";
        } else if (aiPriority && !approvedPriority && pStatus === "Not Analyzed") {
          pStatus = "Pending Review";
        }
        return Object.assign({}, item, {
          status: normalizeStatus(item && item.status),
          aiSuggestedPriority: aiPriority,
          approvedPriority: approvedPriority,
          priorityStatus: pStatus
        });
      });
    } catch (err) {
      console.error("Failed to read CampusFix storage:", err);
      return cloneSamples();
    }
  }

  function saveAll(complaints) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(complaints));
  }

  function getComplaints() {
    const items = ensureSeeded();
    return items.slice().sort(function (a, b) {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  function generateNextId(complaints) {
    let maxNum = 1000;
    const existingIds = new Set();

    complaints.forEach(function (item) {
      if (item.id) existingIds.add(item.id);
      const match = /^CF-(\d+)$/.exec(item.id || "");
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) {
          maxNum = num;
        }
      }
    });

    const storedCounter = parseInt(localStorage.getItem(COUNTER_KEY) || "0", 10);
    if (!Number.isNaN(storedCounter) && storedCounter > maxNum) {
      maxNum = storedCounter;
    }

    let nextNum = maxNum + 1;
    while (existingIds.has("CF-" + nextNum)) {
      nextNum += 1;
    }
    localStorage.setItem(COUNTER_KEY, String(nextNum));
    return "CF-" + nextNum;
  }

  function addComplaint(payload) {
    const complaints = ensureSeeded();
    const now = new Date().toISOString();
    const ai = payload.aiAnalysis || null;
    const hasAi =
      ai &&
      CATEGORIES.includes(ai.suggestedCategory) &&
      PRIORITIES.includes(ai.suggestedPriority) &&
      typeof ai.summary === "string" &&
      ai.summary.trim().length > 0;

    const newItem = {
      id: generateNextId(complaints),
      category: payload.category.trim(),
      department: payload.department.trim(),
      building: payload.building.trim(),
      roomNumber: payload.roomNumber.trim(),
      description: payload.description.trim(),
      imageData: payload.imageData || null,
      imageName: payload.imageData ? payload.imageName || "attached-image.jpg" : null,
      status: "Submitted",
      adminNote: "",
      aiStatus: hasAi ? "Analyzed" : "Unavailable",
      aiSuggestedCategory: hasAi ? ai.suggestedCategory : null,
      aiSummary: hasAi ? ai.summary.trim() : "",
      aiSuggestedPriority: hasAi ? ai.suggestedPriority : null,
      approvedPriority: null,
      priorityStatus: hasAi ? "Pending Review" : "Not Analyzed",
      createdAt: now,
      updatedAt: now
    };
    complaints.unshift(newItem);
    saveAll(complaints);
    return newItem;
  }

  function updateComplaint(id, updates) {
    const complaints = ensureSeeded();
    let updatedItem = null;
    const sanitizedUpdates = Object.assign({}, updates);
    if (Object.prototype.hasOwnProperty.call(sanitizedUpdates, "status")) {
      sanitizedUpdates.status = normalizeStatus(sanitizedUpdates.status);
    }
    if (Object.prototype.hasOwnProperty.call(sanitizedUpdates, "approvedPriority")) {
      sanitizedUpdates.approvedPriority = normalizePriority(
        sanitizedUpdates.approvedPriority
      );
    }
    if (Object.prototype.hasOwnProperty.call(sanitizedUpdates, "priorityStatus")) {
      sanitizedUpdates.priorityStatus = normalizePriorityStatus(
        sanitizedUpdates.priorityStatus
      );
    }

    const nextList = complaints.map(function (item) {
      if (item.id !== id) {
        return item;
      }
      updatedItem = Object.assign({}, item, sanitizedUpdates, {
        status: normalizeStatus(
          sanitizedUpdates.status !== undefined
            ? sanitizedUpdates.status
            : item.status
        ),
        updatedAt: new Date().toISOString()
      });
      return updatedItem;
    });
    saveAll(nextList);
    return updatedItem;
  }

  function deleteComplaint(id) {
    const complaints = ensureSeeded();
    const filtered = complaints.filter(function (item) {
      return item.id !== id;
    });
    saveAll(filtered);
    return filtered;
  }

  function resetSampleData() {
    const seeded = cloneSamples();
    saveAll(seeded);
    localStorage.setItem(COUNTER_KEY, "1006");
    return seeded;
  }

  function getStats(complaints) {
    const list = Array.isArray(complaints) ? complaints : getComplaints();
    const stats = {
      total: list.length,
      submitted: 0,
      inProgress: 0,
      resolved: 0
    };
    list.forEach(function (item) {
      if (item.status === "Submitted") stats.submitted += 1;
      else if (item.status === "In Progress") stats.inProgress += 1;
      else if (item.status === "Resolved") stats.resolved += 1;
    });
    return stats;
  }

  function getStatusBadgeClass(status) {
    if (status === "In Progress") return "badge badge-in-progress";
    if (status === "Resolved") return "badge badge-resolved";
    return "badge badge-submitted";
  }

  function getPriorityBadgeClass(priority) {
    if (priority === "Urgent") return "priority-badge priority-urgent";
    if (priority === "High") return "priority-badge priority-high";
    if (priority === "Normal") return "priority-badge priority-normal";
    if (priority === "Low") return "priority-badge priority-low";
    return "priority-badge priority-none";
  }

  function formatDate(isoString) {
    if (!isoString) return "—";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function escapeHtml(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function compressImageFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !file.type || !file.type.startsWith("image/")) {
        reject(new Error("Please choose a valid image file."));
        return;
      }

      const reader = new FileReader();
      reader.onerror = function () {
        reject(new Error("Could not read the selected image."));
      };
      reader.onload = function (event) {
        const img = new Image();
        img.onerror = function () {
          reject(new Error("Unsupported image format."));
        };
        img.onload = function () {
          const maxDimension = 800;
          let width = img.width;
          let height = img.height;

          if (width > maxDimension || height > maxDimension) {
            if (width >= height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);

          try {
            const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
            resolve(dataUrl);
          } catch (err) {
            reject(err);
          }
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function initMobileNav() {
    const toggle = document.getElementById("navToggle");
    const nav = document.getElementById("primaryNav");
    if (!toggle || !nav) return;

    toggle.addEventListener("click", function () {
      const isOpen = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(isOpen));
    });

    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    if (toastTimer) {
      clearTimeout(toastTimer);
    }
    toastTimer = setTimeout(function () {
      toast.hidden = true;
    }, 3200);
  }

  global.CampusFixStore = {
    STORAGE_KEY: STORAGE_KEY,
    CATEGORIES: CATEGORIES,
    STATUSES: STATUSES,
    PRIORITIES: PRIORITIES,
    PRIORITY_STATUSES: PRIORITY_STATUSES,
    normalizeStatus: normalizeStatus,
    normalizePriority: normalizePriority,
    getComplaints: getComplaints,
    addComplaint: addComplaint,
    updateComplaint: updateComplaint,
    deleteComplaint: deleteComplaint,
    resetSampleData: resetSampleData,
    getStats: getStats,
    getStatusBadgeClass: getStatusBadgeClass,
    getPriorityBadgeClass: getPriorityBadgeClass,
    formatDate: formatDate,
    escapeHtml: escapeHtml,
    compressImageFile: compressImageFile,
    initMobileNav: initMobileNav,
    showToast: showToast
  };
})(window);
