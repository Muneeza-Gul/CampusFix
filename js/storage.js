(function (global) {
  'use strict';

  const STORAGE_KEY = 'campusfix_complaints_v1';

  const ALLOWED_CATEGORIES = [
    'Electrical',
    'Plumbing',
    'Cleanliness',
    'Furniture',
    'Laboratory Equipment',
    'Classroom Equipment',
    'Other',
  ];

  const ALLOWED_STATUSES = ['Submitted', 'In Progress', 'Resolved'];
  const ALLOWED_PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'];

  const SAMPLE_COMPLAINTS = [
    {
      id: 'CF-1001',
      category: 'Electrical',
      department: 'Computer Science',
      building: 'Science Block A',
      roomNumber: 'Lab 204',
      description:
        'Power outlet near the back row of workstations is sparking when plugs are inserted and smells slightly burnt.',
      imageData: '',
      imageName: '',
      status: 'Submitted',
      priority: null,
      priorityStatus: 'Pending Review',
      priorityApprovedAt: null,
      adminNotes: '',
      aiAnalysis: {
        suggestedCategory: 'Electrical',
        summary: 'Sparking power outlet with burnt odor in Science Block A, Lab 204.',
        suggestedPriority: 'Urgent',
        reasoning: 'Active electrical sparking and burning odor pose an immediate fire/shock hazard.',
        isAiSuggestion: true,
        analyzedAt: '2026-12-09T09:15:00.000Z',
      },
      createdAt: '2026-12-09T09:15:00.000Z',
      updatedAt: '2026-12-09T09:15:00.000Z',
    },
    {
      id: 'CF-1002',
      category: 'Plumbing',
      department: 'Student Affairs',
      building: 'Student Center',
      roomNumber: '2nd Floor Washroom',
      description:
        'Pipe under the third sink is leaking steadily onto the floor, creating a slippery puddle near the entrance.',
      imageData: '',
      imageName: '',
      status: 'In Progress',
      priority: 'High',
      priorityStatus: 'Approved',
      priorityApprovedAt: '2026-12-08T14:30:00.000Z',
      adminNotes: 'Plumber dispatched to replace the P-trap gasket.',
      aiAnalysis: {
        suggestedCategory: 'Plumbing',
        summary: 'Active sink pipe leak causing floor puddle in Student Center 2nd Floor Washroom.',
        suggestedPriority: 'High',
        reasoning: 'Continuous water leak creates a slip hazard and potential water damage.',
        isAiSuggestion: true,
        analyzedAt: '2026-12-08T14:10:00.000Z',
      },
      createdAt: '2026-12-08T14:10:00.000Z',
      updatedAt: '2026-12-08T14:30:00.000Z',
    },
    {
      id: 'CF-1003',
      category: 'Classroom Equipment',
      department: 'Business Administration',
      building: 'North Lecture Complex',
      roomNumber: 'Room 112',
      description:
        'Ceiling projector powers on but displays a heavily tinted pink image and flickers every few minutes.',
      imageData: '',
      imageName: '',
      status: 'Submitted',
      priority: 'Normal',
      priorityStatus: 'Overridden',
      priorityApprovedAt: '2026-12-07T11:20:00.000Z',
      adminNotes: 'Scheduled HDMI cable and lamp check between afternoon lectures.',
      aiAnalysis: {
        suggestedCategory: 'Classroom Equipment',
        summary: 'Ceiling projector in Room 112 shows pink tint and intermittent flickering.',
        suggestedPriority: 'High',
        reasoning: 'Impacts lecture visibility.',
        isAiSuggestion: true,
        analyzedAt: '2026-12-07T10:45:00.000Z',
      },
      createdAt: '2026-12-07T10:45:00.000Z',
      updatedAt: '2026-12-07T11:20:00.000Z',
    },
    {
      id: 'CF-1004',
      category: 'Furniture',
      department: 'Central Library',
      building: 'Main Library',
      roomNumber: 'Reading Hall 3B',
      description:
        'Two study chairs near the east windows have loose backrests and wobble when leaned against.',
      imageData: '',
      imageName: '',
      status: 'Resolved',
      priority: 'Low',
      priorityStatus: 'Manual',
      priorityApprovedAt: '2026-12-05T16:00:00.000Z',
      adminNotes: 'Tightened bolts and replaced worn washers on both chairs.',
      aiAnalysis: null,
      createdAt: '2026-12-05T13:00:00.000Z',
      updatedAt: '2026-12-05T16:00:00.000Z',
    },
  ];

  function cloneSamples() {
    return JSON.parse(JSON.stringify(SAMPLE_COMPLAINTS));
  }

  function getComplaints() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = cloneSamples();
        saveComplaints(seeded);
        return seeded;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : cloneSamples();
    } catch {
      return cloneSamples();
    }
  }

  function saveComplaints(list) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  function generateNextId(complaints) {
    let maxNum = 1000;
    for (const item of complaints) {
      const match = /^CF-(\d+)$/i.exec(String(item.id || ''));
      if (match) {
        const num = Number(match[1]);
        if (num > maxNum) maxNum = num;
      }
    }
    return `CF-${maxNum + 1}`;
  }

  function addComplaint(input) {
    const complaints = getComplaints();
    const now = new Date().toISOString();
    const aiAnalysis = input.aiAnalysis || null;

    const record = {
      id: generateNextId(complaints),
      category: ALLOWED_CATEGORIES.includes(input.category) ? input.category : 'Other',
      department: String(input.department || '').trim(),
      building: String(input.building || '').trim(),
      roomNumber: String(input.roomNumber || '').trim(),
      description: String(input.description || '').trim(),
      imageData: input.imageData || '',
      imageName: input.imageName || '',
      status: 'Submitted',
      priority: null,
      priorityStatus: aiAnalysis ? 'Pending Review' : 'Unassigned',
      priorityApprovedAt: null,
      adminNotes: '',
      aiAnalysis,
      createdAt: now,
      updatedAt: now,
    };

    complaints.unshift(record);
    saveComplaints(complaints);
    return record;
  }

  function updateComplaint(id, updates) {
    const complaints = getComplaints();
    const idx = complaints.findIndex((c) => c.id === id);
    if (idx === -1) return null;

    const current = complaints[idx];
    const next = {
      ...current,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    complaints[idx] = next;
    saveComplaints(complaints);
    return next;
  }

  function resetSampleData() {
    const seeded = cloneSamples();
    saveComplaints(seeded);
    return seeded;
  }

  function getStats(complaints) {
    const list = Array.isArray(complaints) ? complaints : getComplaints();
    const total = list.length;
    const submitted = list.filter((c) => c.status === 'Submitted').length;
    const inProgress = list.filter((c) => c.status === 'In Progress').length;
    const resolved = list.filter((c) => c.status === 'Resolved').length;
    const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;
    return { total, submitted, inProgress, resolved, resolutionRate };
  }

  function formatDate(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  global.CampusFixStorage = {
    ALLOWED_CATEGORIES,
    ALLOWED_STATUSES,
    ALLOWED_PRIORITIES,
    getComplaints,
    saveComplaints,
    addComplaint,
    updateComplaint,
    resetSampleData,
    getStats,
    formatDate,
    escapeHtml,
  };
})(window);
