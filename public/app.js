const state = {
  repository: null,
  incidents: [],
  filtered: [],
  showAllDescriptions: false,
  descriptionStateFocus: null,
  descriptionChannelFocus: null,
  descriptionCategoryFocus: null,
  descriptionAssigneeFocus: null,
  expandedWeeklyYears: new Set(),
  channelChart: {
    data: [],
    total: 0
  },
  filters: {
    service: new Set(),
    assignee: new Set(),
    priority: new Set(),
    state: new Set(),
    channel: new Set()
  }
};

const elements = {
  uploadForm: document.getElementById("uploadForm"),
  fileInput: document.getElementById("incidentFile"),
  statusText: document.getElementById("statusText"),
  dataAvailableText: document.getElementById("dataAvailableText"),
  metaText: document.getElementById("metaText"),
  serviceFilterDropdown: document.getElementById("serviceFilterDropdown"),
  assigneeFilterDropdown: document.getElementById("assigneeFilterDropdown"),
  priorityFilterDropdown: document.getElementById("priorityFilterDropdown"),
  stateFilterDropdown: document.getElementById("stateFilterDropdown"),
  channelFilterDropdown: document.getElementById("channelFilterDropdown"),
  serviceFilterSummary: document.getElementById("serviceFilterSummary"),
  assigneeFilterSummary: document.getElementById("assigneeFilterSummary"),
  priorityFilterSummary: document.getElementById("priorityFilterSummary"),
  stateFilterSummary: document.getElementById("stateFilterSummary"),
  channelFilterSummary: document.getElementById("channelFilterSummary"),
  serviceFilterMenu: document.getElementById("serviceFilterMenu"),
  assigneeFilterMenu: document.getElementById("assigneeFilterMenu"),
  priorityFilterMenu: document.getElementById("priorityFilterMenu"),
  stateFilterMenu: document.getElementById("stateFilterMenu"),
  channelFilterMenu: document.getElementById("channelFilterMenu"),
  createdFromFilter: document.getElementById("createdFromFilter"),
  createdToFilter: document.getElementById("createdToFilter"),
  resetFilters: document.getElementById("resetFilters"),
  totalIncidentsCard: document.getElementById("totalIncidentsCard"),
  closedIncidentsCard: document.getElementById("closedIncidentsCard"),
  resolvedIncidentsCard: document.getElementById("resolvedIncidentsCard"),
  canceledIncidentsCard: document.getElementById("canceledIncidentsCard"),
  openIncidentsCard: document.getElementById("openIncidentsCard"),
  totalIncidents: document.getElementById("totalIncidents"),
  closedIncidents: document.getElementById("closedIncidents"),
  resolvedIncidents: document.getElementById("resolvedIncidents"),
  canceledIncidents: document.getElementById("canceledIncidents"),
  openIncidents: document.getElementById("openIncidents"),
  slaRate: document.getElementById("slaRate"),
  serviceTable: document.getElementById("serviceTable"),
  categoryTable: document.getElementById("categoryTable"),
  channelTable: document.getElementById("channelTable"),
  assigneeTable: document.getElementById("assigneeTable"),
  priorityTable: document.getElementById("priorityTable"),
  stateTable: document.getElementById("stateTable"),
  weekTable: document.getElementById("weekTable"),
  descriptionHeading: document.getElementById("descriptionHeading"),
  allIncidentDescriptionsSection: document.getElementById("allIncidentDescriptionsSection"),
  descriptionTable: document.getElementById("descriptionTable"),
  channelDonut: document.getElementById("channelDonut"),
  channelTooltip: document.getElementById("channelTooltip")
};

const donutGeometry = {
  centerX: 90,
  centerY: 90,
  outerRadius: 79,
  innerRadius: 48
};

const filterConfig = [
  {
    key: "service",
    field: "serviceOffering",
    dropdown: elements.serviceFilterDropdown,
    summary: elements.serviceFilterSummary,
    menu: elements.serviceFilterMenu,
    placeholder: "All Services"
  },
  {
    key: "assignee",
    field: "assignee",
    dropdown: elements.assigneeFilterDropdown,
    summary: elements.assigneeFilterSummary,
    menu: elements.assigneeFilterMenu,
    placeholder: "All Assignees"
  },
  {
    key: "priority",
    field: "priority",
    dropdown: elements.priorityFilterDropdown,
    summary: elements.priorityFilterSummary,
    menu: elements.priorityFilterMenu,
    placeholder: "All Priorities"
  },
  {
    key: "state",
    field: "state",
    dropdown: elements.stateFilterDropdown,
    summary: elements.stateFilterSummary,
    menu: elements.stateFilterMenu,
    placeholder: "All States"
  },
  {
    key: "channel",
    field: "channel",
    dropdown: elements.channelFilterDropdown,
    summary: elements.channelFilterSummary,
    menu: elements.channelFilterMenu,
    placeholder: "All Channels"
  }
];

function showStatus(text, isError = false) {
  elements.statusText.textContent = text;
  elements.statusText.style.color = isError ? "#b5443f" : "#1f8a5f";
}

function safeLower(value) {
  return String(value || "").trim().toLowerCase();
}

function parseSlaMetFromValue(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const text = safeLower(value);
  if (!text) {
    return null;
  }

  if (text.includes("within service target") || text.includes("within sla") || text.includes("met")) {
    return true;
  }

  if (text.includes("service target breached") || text.includes("breached") || text.includes("missed")) {
    return false;
  }

  if (["yes", "true", "1"].includes(text)) {
    return true;
  }

  if (["no", "false", "0"].includes(text)) {
    return false;
  }

  return null;
}

function getSlaMetFlag(item) {
  if (typeof item.slaMet === "boolean") {
    return item.slaMet;
  }

  const raw = item.raw || {};
  const candidates = [
    raw["Issue Timelines"],
    raw["Issue Timeline"],
    raw["Service Target Breached"],
    raw["Target SLA timelines"],
    raw["SLA Met"],
    raw["Within SLA"]
  ];

  for (const candidate of candidates) {
    const parsed = parseSlaMetFromValue(candidate);
    if (parsed !== null) {
      return parsed;
    }
  }

  return null;
}

function parseNamedMonthDate(value) {
  const text = String(value || "").trim();
  const match = text.match(/^(\d{1,2})[-\s\/](\w{3,9})[-\s\/,](\d{2,4})$/);
  if (!match) {
    return null;
  }

  const day = Number(match[1]);
  const monthToken = match[2].slice(0, 3).toLowerCase();
  const yearToken = Number(match[3]);

  const monthMap = {
    jan: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    may: 4,
    jun: 5,
    jul: 6,
    aug: 7,
    sep: 8,
    oct: 9,
    nov: 10,
    dec: 11
  };

  if (!Object.prototype.hasOwnProperty.call(monthMap, monthToken)) {
    return null;
  }

  const year = yearToken < 100 ? 2000 + yearToken : yearToken;
  const candidate = new Date(year, monthMap[monthToken], day);
  if (Number.isNaN(candidate.getTime())) {
    return null;
  }

  if (candidate.getDate() !== day || candidate.getMonth() !== monthMap[monthToken] || candidate.getFullYear() !== year) {
    return null;
  }

  return candidate;
}

function toDate(value) {
  if (!value) {
    return null;
  }

  const numeric = Number(String(value).trim());
  if (!Number.isNaN(numeric) && numeric > 59) {
    const excelDate = new Date(Math.round((numeric - 25569) * 86400 * 1000));
    if (!Number.isNaN(excelDate.getTime())) {
      return excelDate;
    }
  }

  if (/^\d{1,2}[-\/]\d{1,2}[-\/]\d{4}$/.test(String(value).trim())) {
    const [dayRaw, monthRaw, yearRaw] = String(value).trim().split(/[-\/]/);
    const day = Number(dayRaw);
    const month = Number(monthRaw);
    const year = Number(yearRaw);
    const candidate = new Date(year, month - 1, day);
    if (candidate.getFullYear() === year && candidate.getMonth() === month - 1 && candidate.getDate() === day) {
      return candidate;
    }
  }

  const namedMonthDate = parseNamedMonthDate(value);
  if (namedMonthDate) {
    return namedMonthDate;
  }

  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed;
  }

  return null;
}

function byCountDesc(a, b) {
  return b.count - a.count;
}

function parseFilterDate(value) {
  if (!value) {
    return null;
  }

  const text = String(value).trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const parsedIso = new Date(`${text}T00:00:00`);
    return Number.isNaN(parsedIso.getTime()) ? null : parsedIso;
  }

  if (/^\d{1,2}[-\/]\d{1,2}[-\/]\d{4}$/.test(text)) {
    const [dayRaw, monthRaw, yearRaw] = text.split(/[-\/]/);
    const day = Number(dayRaw);
    const month = Number(monthRaw);
    const year = Number(yearRaw);
    const candidate = new Date(year, month - 1, day);
    if (candidate.getFullYear() === year && candidate.getMonth() === month - 1 && candidate.getDate() === day) {
      return candidate;
    }
  }

  const namedMonthDate = parseNamedMonthDate(text);
  if (namedMonthDate) {
    return new Date(namedMonthDate.getFullYear(), namedMonthDate.getMonth(), namedMonthDate.getDate());
  }

  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function formatDateYmd(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDateDmy(date) {
  return `${String(date.getDate()).padStart(2, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${date.getFullYear()}`;
}

function getIsoWeekNumber(date) {
  const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  return Math.ceil((((utcDate - yearStart) / 86400000) + 1) / 7);
}

function parseWeekNumber(value) {
  const text = String(value || "").trim();
  if (!text) {
    return null;
  }
  const match = text.match(/\d+/);
  if (!match) {
    return null;
  }
  const week = Number(match[0]);
  return Number.isNaN(week) ? null : week;
}

function getCalendarWeekDateRange(year, week) {
  const jan4 = new Date(year, 0, 4);
  const jan4Day = (jan4.getDay() + 6) % 7;
  const weekOneMonday = new Date(year, 0, 4 - jan4Day);
  const start = new Date(weekOneMonday);
  start.setDate(weekOneMonday.getDate() + ((week - 1) * 7));
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start, end };
}

function getCreatedDateBounds(incidents) {
  const dates = incidents
    .map((item) => toDate(item.createdAt))
    .filter((date) => date)
    .map((date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()))
    .sort((a, b) => a - b);

  if (!dates.length) {
    return null;
  }

  return {
    min: dates[0],
    max: dates[dates.length - 1]
  };
}

function isWithinCreatedDateRange(createdAt, fromDate, toDateBound) {
  if (!fromDate && !toDateBound) {
    return true;
  }

  const createdDate = toDate(createdAt);
  if (!createdDate) {
    return false;
  }

  const dayStart = new Date(createdDate.getFullYear(), createdDate.getMonth(), createdDate.getDate());
  if (fromDate && dayStart < fromDate) {
    return false;
  }
  if (toDateBound && dayStart > toDateBound) {
    return false;
  }
  return true;
}

function groupBy(list, keySelector) {
  const map = new Map();
  list.forEach((item) => {
    const key = keySelector(item) || "Unknown";
    map.set(key, (map.get(key) || 0) + 1);
  });
  return Array.from(map.entries()).map(([key, count]) => ({ key, count })).sort(byCountDesc);
}

function pct(count, total) {
  if (!total) {
    return "0.0%";
  }
  return `${((count / total) * 100).toFixed(1)}%`;
}

function renderRows(target, rows, total, transform) {
  target.innerHTML = rows.length
    ? rows.map((row, index) => transform(row, index, total)).join("")
    : '<tr><td colspan="4">No data for current filters.</td></tr>';
}

function navigateToAllDescriptions() {
  state.descriptionStateFocus = null;
  state.descriptionChannelFocus = null;
  state.descriptionCategoryFocus = null;
  state.descriptionAssigneeFocus = null;
  state.showAllDescriptions = true;
  renderDashboard(state.filtered);
  if (elements.allIncidentDescriptionsSection) {
    elements.allIncidentDescriptionsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    window.location.hash = "allIncidentDescriptionsSection";
  }
  showStatus("Showing all incident descriptions for current filters.");
}

function matchesStateFocus(item, focus) {
  const value = safeLower(item.state);
  if (focus === "closed") {
    return value.includes("closed");
  }
  if (focus === "resolved") {
    return value.includes("resolved");
  }
  if (focus === "canceled") {
    return value.includes("cancel") || value.includes("withdrawn");
  }
  if (focus === "open") {
    return value.includes("open");
  }
  return true;
}

function navigateToAllDescriptionsByState(focus) {
  state.descriptionStateFocus = focus;
  state.descriptionChannelFocus = null;
  state.descriptionCategoryFocus = null;
  state.descriptionAssigneeFocus = null;
  state.showAllDescriptions = true;
  renderDashboard(state.filtered);
  if (elements.allIncidentDescriptionsSection) {
    elements.allIncidentDescriptionsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    window.location.hash = "allIncidentDescriptionsSection";
  }
  showStatus(`Showing all ${focus} incident descriptions for current filters.`);
}

function navigateToAllDescriptionsByChannel(channel) {
  state.descriptionStateFocus = null;
  state.descriptionChannelFocus = channel;
  state.descriptionCategoryFocus = null;
  state.descriptionAssigneeFocus = null;
  state.showAllDescriptions = true;
  renderDashboard(state.filtered);
  if (elements.allIncidentDescriptionsSection) {
    elements.allIncidentDescriptionsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    window.location.hash = "allIncidentDescriptionsSection";
  }
  showStatus(`Showing all incident descriptions for channel: ${channel}.`);
}

function navigateToAllDescriptionsByCategory(category) {
  state.descriptionStateFocus = null;
  state.descriptionChannelFocus = null;
  state.descriptionCategoryFocus = category;
  state.descriptionAssigneeFocus = null;
  state.showAllDescriptions = true;
  renderDashboard(state.filtered);
  if (elements.allIncidentDescriptionsSection) {
    elements.allIncidentDescriptionsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    window.location.hash = "allIncidentDescriptionsSection";
  }
  showStatus(`Showing all incident descriptions for category: ${category}.`);
}

function navigateToAllDescriptionsByAssignee(assignee) {
  state.descriptionStateFocus = null;
  state.descriptionChannelFocus = null;
  state.descriptionCategoryFocus = null;
  state.descriptionAssigneeFocus = assignee;
  state.showAllDescriptions = true;
  renderDashboard(state.filtered);
  if (elements.allIncidentDescriptionsSection) {
    elements.allIncidentDescriptionsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    window.location.hash = "allIncidentDescriptionsSection";
  }
  showStatus(`Showing all incident descriptions for assignee: ${assignee}.`);
}

function updateKpis(data) {
  const total = data.length;
  const closed = data.filter((x) => safeLower(x.state).includes("closed")).length;
  const resolved = data.filter((x) => safeLower(x.state).includes("resolved")).length;
  const canceled = data.filter((x) => safeLower(x.state).includes("cancel") || safeLower(x.state).includes("withdrawn")).length;
  const open = data.filter((x) => safeLower(x.state).includes("open")).length;

  const slaFlags = data.map((x) => getSlaMetFlag(x)).filter((flag) => flag !== null);
  const met = slaFlags.filter((flag) => flag).length;
  const metPctNumber = slaFlags.length ? (met / slaFlags.length) * 100 : null;
  const metPct = slaFlags.length ? pct(met, slaFlags.length) : "N/A";

  elements.totalIncidents.textContent = total;
  elements.closedIncidents.textContent = closed;
  elements.resolvedIncidents.textContent = resolved;
  elements.canceledIncidents.textContent = canceled;
  elements.openIncidents.textContent = open;
  elements.slaRate.textContent = `${met} `;
  const pctSpan = document.createElement("span");
  pctSpan.className = "sla-percent";
  if (metPctNumber === null) {
    pctSpan.classList.add("neutral");
  } else if (metPctNumber > 90) {
    pctSpan.classList.add("good");
  } else {
    pctSpan.classList.add("bad");
  }
  pctSpan.textContent = `(${metPct})`;
  elements.slaRate.appendChild(pctSpan);
}

function updateFilterSummary(config) {
  const selections = Array.from(state.filters[config.key]);
  if (!selections.length) {
    config.summary.textContent = config.placeholder;
    return;
  }

  if (selections.length === 1) {
    config.summary.textContent = selections[0];
    return;
  }

  config.summary.textContent = `${selections.length} selected`;
}

function renderFilterOptions(config, values) {
  const available = new Set(values);
  state.filters[config.key] = new Set(Array.from(state.filters[config.key]).filter((value) => available.has(value)));

  config.menu.innerHTML = "";

  if (!values.length) {
    const empty = document.createElement("div");
    empty.className = "multi-empty";
    empty.textContent = "No options available";
    config.menu.appendChild(empty);
    updateFilterSummary(config);
    return;
  }

  values.forEach((value) => {
    const option = document.createElement("label");
    option.className = "multi-option";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = value;
    input.checked = state.filters[config.key].has(value);

    input.addEventListener("change", () => {
      if (input.checked) {
        state.filters[config.key].add(value);
      } else {
        state.filters[config.key].delete(value);
      }

      updateFilterSummary(config);
      applyFilters();
    });

    const text = document.createElement("span");
    text.textContent = value;

    option.appendChild(input);
    option.appendChild(text);
    config.menu.appendChild(option);
  });

  updateFilterSummary(config);
}

function refreshFiltersFromRepository(incidents) {
  const unique = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b));

  renderFilterOptions(filterConfig[0], unique(incidents.map((x) => x.serviceOffering)));
  renderFilterOptions(filterConfig[1], unique(incidents.map((x) => x.assignee)));
  renderFilterOptions(filterConfig[2], unique(incidents.map((x) => x.priority)));
  renderFilterOptions(filterConfig[3], unique(incidents.map((x) => x.state)));
  renderFilterOptions(filterConfig[4], unique(incidents.map((x) => x.channel)));
}

function applyFilters() {
  const selectedServices = state.filters.service;
  const selectedAssignees = state.filters.assignee;
  const selectedPriorities = state.filters.priority;
  const selectedStates = state.filters.state;
  const selectedChannels = state.filters.channel;

  const fromRaw = parseFilterDate(elements.createdFromFilter.value);
  const toRaw = parseFilterDate(elements.createdToFilter.value);
  const fromDate = fromRaw && toRaw && fromRaw > toRaw ? toRaw : fromRaw;
  const toDateBound = fromRaw && toRaw && fromRaw > toRaw ? fromRaw : toRaw;

  state.filtered = state.incidents.filter((item) => {
    const matchesService = !selectedServices.size || selectedServices.has(item.serviceOffering);
    const matchesAssignee = !selectedAssignees.size || selectedAssignees.has(item.assignee);
    const matchesPriority = !selectedPriorities.size || selectedPriorities.has(item.priority);
    const matchesState = !selectedStates.size || selectedStates.has(item.state);
    const matchesChannel = !selectedChannels.size || selectedChannels.has(item.channel);
    const matchesCreatedRange = isWithinCreatedDateRange(item.createdAt, fromDate, toDateBound);

    return matchesService && matchesAssignee && matchesPriority && matchesState && matchesChannel && matchesCreatedRange;
  });

  const hasPeriodFilter = Boolean(fromDate || toDateBound);
  if (hasPeriodFilter && state.filtered.length === 0) {
    const bounds = getCreatedDateBounds(state.incidents);
    if (bounds) {
      showStatus(`No records found in selected Period (Reported Date). Available range: ${formatDateYmd(bounds.min)} to ${formatDateYmd(bounds.max)}.`, true);
    }
  } else if (elements.statusText.textContent.startsWith("No records found in selected Period.")) {
    showStatus("");
  }

  renderDashboard(state.filtered);
}

function closeAllDropdowns(exceptKey = "") {
  filterConfig.forEach((config) => {
    if (config.key !== exceptKey) {
      config.dropdown.classList.remove("open");
    }
  });
}

function initDropdownFilters() {
  filterConfig.forEach((config) => {
    config.summary.addEventListener("click", (event) => {
      event.stopPropagation();
      const isOpen = config.dropdown.classList.contains("open");
      closeAllDropdowns(config.key);
      if (!isOpen) {
        config.dropdown.classList.add("open");
      }
    });

    config.menu.addEventListener("click", (event) => {
      event.stopPropagation();
    });
  });

  document.addEventListener("click", () => {
    closeAllDropdowns();
  });
}

function drawDonut(data, hoverIndex = -1) {
  const canvas = elements.channelDonut;
  const ctx = canvas.getContext("2d");
  const colors = ["#1f618d", "#1f8a5f", "#c06b19", "#a25ddc", "#0f8a99", "#b5443f", "#44566c"];
  const total = data.reduce((acc, item) => acc + item.count, 0);

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (!total) {
    return;
  }

  let start = -Math.PI / 2;
  data.forEach((item, index) => {
    const angle = (item.count / total) * Math.PI * 2;
    const end = start + angle;
    const mid = start + angle / 2;
    const offset = index === hoverIndex ? 7 : 0;
    const cx = donutGeometry.centerX + Math.cos(mid) * offset;
    const cy = donutGeometry.centerY + Math.sin(mid) * offset;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, donutGeometry.outerRadius, start, end);
    ctx.closePath();
    ctx.fillStyle = colors[index % colors.length];
    ctx.fill();
    start = end;
  });

  ctx.beginPath();
  ctx.arc(donutGeometry.centerX, donutGeometry.centerY, donutGeometry.innerRadius, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();

  ctx.fillStyle = "#123658";
  ctx.font = "700 28px Manrope";
  ctx.textAlign = "center";
  ctx.fillText(String(total), donutGeometry.centerX, donutGeometry.centerY + 6);
}

function findDonutSegmentIndex(mouseX, mouseY, data, total) {
  if (!total) {
    return -1;
  }

  const dx = mouseX - donutGeometry.centerX;
  const dy = mouseY - donutGeometry.centerY;
  const distance = Math.sqrt(dx * dx + dy * dy);
  if (distance < donutGeometry.innerRadius || distance > donutGeometry.outerRadius + 10) {
    return -1;
  }

  let angle = Math.atan2(dy, dx);
  if (angle < -Math.PI / 2) {
    angle += Math.PI * 2;
  }

  const normalized = angle + Math.PI / 2;
  let cursor = 0;

  for (let i = 0; i < data.length; i += 1) {
    const part = (data[i].count / total) * Math.PI * 2;
    if (normalized >= cursor && normalized < cursor + part) {
      return i;
    }
    cursor += part;
  }

  return -1;
}

function hideChannelTooltip() {
  elements.channelTooltip.style.display = "none";
}

function showChannelTooltip(mouseX, mouseY, item, total) {
  elements.channelTooltip.style.left = `${mouseX}px`;
  elements.channelTooltip.style.top = `${mouseY}px`;
  elements.channelTooltip.style.display = "block";
  elements.channelTooltip.textContent = `${item.key}: ${item.count} (${pct(item.count, total)})`;
}

function initChannelDonutHover() {
  const canvas = elements.channelDonut;

  canvas.addEventListener("mousemove", (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const mouseX = (event.clientX - rect.left) * scaleX;
    const mouseY = (event.clientY - rect.top) * scaleY;

    const data = state.channelChart.data;
    const total = state.channelChart.total;
    const index = findDonutSegmentIndex(mouseX, mouseY, data, total);

    drawDonut(data, index);
    if (index >= 0) {
      showChannelTooltip(mouseX, mouseY, data[index], total);
    } else {
      hideChannelTooltip();
    }
  });

  canvas.addEventListener("mouseleave", () => {
    hideChannelTooltip();
    drawDonut(state.channelChart.data, -1);
  });

  canvas.addEventListener("click", (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const mouseX = (event.clientX - rect.left) * scaleX;
    const mouseY = (event.clientY - rect.top) * scaleY;
    const data = state.channelChart.data;
    const total = state.channelChart.total;
    const index = findDonutSegmentIndex(mouseX, mouseY, data, total);
    if (index >= 0) {
      navigateToAllDescriptionsByChannel(data[index].key);
    }
  });
}

function renderDashboard(data) {
  const total = data.length;
  updateKpis(data);

  const services = groupBy(data, (x) => x.serviceOffering).slice(0, 12);
  renderRows(elements.serviceTable, services, total, (row, idx, t) => (
    `<tr><td>${idx + 1}</td><td>${row.key}</td><td><strong>${row.count}</strong></td><td>${pct(row.count, t)}</td><td><div class="dist-track"><span class="dist-fill" style="width:${t ? ((row.count / t) * 100).toFixed(1) : 0}%"></span></div></td></tr>`
  ));

  const categories = groupBy(data, (x) => x.category).slice(0, 12);
  renderRows(elements.categoryTable, categories, total, (row, idx, t) => (
    `<tr><td>${idx + 1}</td><td><button type="button" class="channel-count-link" data-category="${row.key}">${row.key}</button></td><td><button type="button" class="channel-count-link" data-category="${row.key}"><strong>${row.count}</strong></button></td><td>${pct(row.count, t)}</td></tr>`
  ));
  elements.categoryTable.querySelectorAll(".channel-count-link").forEach((button) => {
    button.addEventListener("click", () => {
      navigateToAllDescriptionsByCategory(button.dataset.category || "Unknown");
    });
  });

  const channels = groupBy(data, (x) => x.channel).slice(0, 8);
  renderRows(elements.channelTable, channels, total, (row, idx, t) => (
    `<tr><td>${idx + 1}</td><td><button type="button" class="channel-count-link" data-channel="${row.key}">${row.key}</button></td><td><button type="button" class="channel-count-link" data-channel="${row.key}"><strong>${row.count}</strong></button></td><td>${pct(row.count, t)}</td></tr>`
  ));

  elements.channelTable.querySelectorAll(".channel-count-link").forEach((button) => {
    button.addEventListener("click", () => {
      navigateToAllDescriptionsByChannel(button.dataset.channel || "Unknown");
    });
  });

  state.channelChart.data = channels;
  state.channelChart.total = channels.reduce((acc, item) => acc + item.count, 0);
  drawDonut(channels);

  const assignees = groupBy(data, (x) => x.assignee).slice(0, 10);
  renderRows(elements.assigneeTable, assignees, total, (row, idx, t) => (
    `<tr><td>${idx + 1}</td><td><button type="button" class="channel-count-link" data-assignee="${row.key}">${row.key}</button></td><td><button type="button" class="channel-count-link" data-assignee="${row.key}"><strong>${row.count}</strong></button></td><td>${pct(row.count, t)}</td></tr>`
  ));
  elements.assigneeTable.querySelectorAll(".channel-count-link").forEach((button) => {
    button.addEventListener("click", () => {
      navigateToAllDescriptionsByAssignee(button.dataset.assignee || "Unassigned");
    });
  });

  const priorities = groupBy(data, (x) => x.priority).slice(0, 10);
  renderRows(elements.priorityTable, priorities, total, (row, _idx, t) => (
    `<tr><td>${row.key}</td><td><strong>${row.count}</strong></td><td>${pct(row.count, t)}</td></tr>`
  ));

  const states = groupBy(data, (x) => x.state).slice(0, 10);
  renderRows(elements.stateTable, states, total, (row, _idx, t) => (
    `<tr><td>${row.key}</td><td><strong>${row.count}</strong></td><td>${pct(row.count, t)}</td></tr>`
  ));

  let descriptionBaseData = data;
  if (state.descriptionStateFocus) {
    descriptionBaseData = descriptionBaseData.filter((item) => matchesStateFocus(item, state.descriptionStateFocus));
  }
  if (state.descriptionChannelFocus) {
    descriptionBaseData = descriptionBaseData.filter((item) => item.channel === state.descriptionChannelFocus);
  }
  if (state.descriptionCategoryFocus) {
    descriptionBaseData = descriptionBaseData.filter((item) => item.category === state.descriptionCategoryFocus);
  }
  if (state.descriptionAssigneeFocus) {
    descriptionBaseData = descriptionBaseData.filter((item) => item.assignee === state.descriptionAssigneeFocus);
  }
  const descriptions = groupBy(descriptionBaseData, (x) => x.shortDescription);
  const descriptionRows = state.showAllDescriptions ? descriptions : descriptions.slice(0, 10);
  if (state.showAllDescriptions) {
    if (state.descriptionChannelFocus) {
      elements.descriptionHeading.textContent = `All Incident Descriptions - Channel: ${state.descriptionChannelFocus}`;
    } else if (state.descriptionCategoryFocus) {
      elements.descriptionHeading.textContent = `All Incident Descriptions - Category: ${state.descriptionCategoryFocus}`;
    } else if (state.descriptionAssigneeFocus) {
      elements.descriptionHeading.textContent = `All Incident Descriptions - Assignee: ${state.descriptionAssigneeFocus}`;
    } else if (state.descriptionStateFocus === "open") {
      elements.descriptionHeading.textContent = "All Incident Descriptions - Open";
    } else if (state.descriptionStateFocus === "closed") {
      elements.descriptionHeading.textContent = "All Incident Descriptions - Closed";
    } else if (state.descriptionStateFocus === "resolved") {
      elements.descriptionHeading.textContent = "All Incident Descriptions - Resolved";
    } else if (state.descriptionStateFocus === "canceled") {
      elements.descriptionHeading.textContent = "All Incident Descriptions - Canceled";
    } else {
      elements.descriptionHeading.textContent = "All Incident Descriptions";
    }
  } else {
    elements.descriptionHeading.textContent = "Top Frequent Short Descriptions";
  }
  renderRows(elements.descriptionTable, descriptionRows, total, (row, idx, t) => (
    `<tr><td>${idx + 1}</td><td>${row.key}</td><td><strong>${row.count}</strong></td><td>${pct(row.count, t)}</td></tr>`
  ));

  const weeklyMap = new Map();
  data.forEach((item) => {
    const reportedDate = toDate(item.createdAt || (item.raw && item.raw["Reported Date"]));
    if (!reportedDate) {
      return;
    }

    const rawWeek = item.raw && item.raw["Reported Date CW"];
    const week = parseWeekNumber(rawWeek) || getIsoWeekNumber(reportedDate);
    const year = reportedDate.getFullYear();
    const key = `${year}-CW-${String(week).padStart(2, "0")}`;
    const dayOnly = new Date(reportedDate.getFullYear(), reportedDate.getMonth(), reportedDate.getDate());

    const existing = weeklyMap.get(key);
    if (existing) {
      existing.count += 1;
      if (dayOnly < existing.minDate) {
        existing.minDate = dayOnly;
      }
      if (dayOnly > existing.maxDate) {
        existing.maxDate = dayOnly;
      }
    } else {
      weeklyMap.set(key, {
        year,
        week,
        count: 1,
        minDate: dayOnly,
        maxDate: dayOnly
      });
    }
  });

  const weeklyRows = Array.from(weeklyMap.entries())
    .map(([key, value]) => {
      const calendarRange = getCalendarWeekDateRange(value.year, value.week);
      return {
        key: `${value.year} / CW ${String(value.week).padStart(2, "0")}`,
        year: value.year,
        week: value.week,
        count: value.count,
        weekDate: `${formatDateDmy(calendarRange.start)} to ${formatDateDmy(calendarRange.end)}`,
        minDate: calendarRange.start,
        maxDate: calendarRange.end
      };
    })
    .sort((a, b) => (a.year - b.year) || (a.week - b.week));

  const years = new Map();
  weeklyRows.forEach((row) => {
    const existing = years.get(row.year);
    if (existing) {
      existing.count += row.count;
      existing.weeks.push(row);
      if (row.minDate < existing.minDate) {
        existing.minDate = row.minDate;
      }
      if (row.maxDate > existing.maxDate) {
        existing.maxDate = row.maxDate;
      }
      return;
    }
    years.set(row.year, {
      year: row.year,
      count: row.count,
      weeks: [row],
      minDate: row.minDate,
      maxDate: row.maxDate
    });
  });

  const yearRows = Array.from(years.values()).sort((a, b) => a.year - b.year);
  if (!yearRows.length) {
    elements.weekTable.innerHTML = '<tr><td colspan="5">No data for current filters.</td></tr>';
  } else {
    const html = [];
    yearRows.forEach((yearRow) => {
      const isExpanded = state.expandedWeeklyYears.has(yearRow.year);
      const yearDateRange = `${formatDateDmy(yearRow.minDate)} to ${formatDateDmy(yearRow.maxDate)}`;
      html.push(`<tr class="year-summary-row"><td><button type="button" class="year-toggle" data-year="${yearRow.year}">${isExpanded ? "-" : "+"}</button> ${yearRow.year}</td><td>All CW</td><td>${yearDateRange}</td><td><strong>${yearRow.count}</strong></td><td>${pct(yearRow.count, total)}</td></tr>`);

      if (isExpanded) {
        yearRow.weeks.forEach((weekRow) => {
          html.push(`<tr class="year-detail-row"><td></td><td>CW ${String(weekRow.week).padStart(2, "0")}</td><td>${weekRow.weekDate}</td><td><strong>${weekRow.count}</strong></td><td>${pct(weekRow.count, total)}</td></tr>`);
        });
      }
    });
    elements.weekTable.innerHTML = html.join("");
    elements.weekTable.querySelectorAll(".year-toggle").forEach((button) => {
      button.addEventListener("click", () => {
        const year = Number(button.dataset.year);
        if (state.expandedWeeklyYears.has(year)) {
          state.expandedWeeklyYears.delete(year);
        } else {
          state.expandedWeeklyYears.add(year);
        }
        renderDashboard(state.filtered);
      });
    });
  }
}

function refreshMeta(repository) {
  if (!repository || !repository.updatedAt) {
    if (elements.dataAvailableText) {
      elements.dataAvailableText.textContent = "Data Available upto : dd-mm-yyyy";
    }
    elements.metaText.textContent = "No incident repository loaded yet. Upload Incident_ALL.xlsx to begin.";
    return;
  }

  const bounds = getCreatedDateBounds(repository.incidents || []);
  const latestReportedDate = bounds ? formatDateDmy(bounds.max) : "dd-mm-yyyy";
  if (elements.dataAvailableText) {
    elements.dataAvailableText.textContent = `Data Available upto : ${latestReportedDate}`;
  }

  const updated = new Date(repository.updatedAt).toLocaleString();
  elements.metaText.textContent = `Source: ${repository.sourceFile} | Sheet: ${repository.meta.sheet || "Unknown"} | Rows: ${repository.meta.rowCount} | Last Sync: ${updated}`;
}

async function loadRepository() {
  try {
    const response = await fetch("/api/data");
    if (!response.ok) {
      throw new Error("Failed to load repository data.");
    }

    const repository = await response.json();
    state.repository = repository;
    state.incidents = repository.incidents || [];

    refreshMeta(repository);
    refreshFiltersFromRepository(state.incidents);
    applyFilters();
  } catch (error) {
    showStatus(error.message, true);
  }
}

elements.uploadForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const file = elements.fileInput.files[0];
  if (!file) {
    showStatus("Choose Incident_ALL.xlsx before syncing.", true);
    return;
  }

  const formData = new FormData();
  formData.append("incidentFile", file);

  showStatus("Uploading and syncing repository...");

  try {
    const response = await fetch("/api/upload", {
      method: "POST",
      body: formData
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || "Upload failed.");
    }

    state.repository = payload.repository;
    state.incidents = payload.repository.incidents || [];

    refreshMeta(payload.repository);
    refreshFiltersFromRepository(state.incidents);
    applyFilters();
    showStatus("Repository synced successfully. Dashboard updated with live data.");
  } catch (error) {
    showStatus(error.message, true);
  }
});

elements.resetFilters.addEventListener("click", () => {
  filterConfig.forEach((config) => {
    state.filters[config.key].clear();

    config.menu.querySelectorAll("input[type='checkbox']").forEach((checkbox) => {
      checkbox.checked = false;
    });

    updateFilterSummary(config);
  });

  elements.createdFromFilter.value = "";
  elements.createdToFilter.value = "";
  state.descriptionStateFocus = null;
  state.descriptionChannelFocus = null;
  state.descriptionCategoryFocus = null;
  state.descriptionAssigneeFocus = null;

  applyFilters();
});

elements.totalIncidentsCard.addEventListener("click", () => {
  navigateToAllDescriptions();
});

elements.closedIncidentsCard.addEventListener("click", () => {
  navigateToAllDescriptionsByState("closed");
});

elements.resolvedIncidentsCard.addEventListener("click", () => {
  navigateToAllDescriptionsByState("resolved");
});

elements.canceledIncidentsCard.addEventListener("click", () => {
  navigateToAllDescriptionsByState("canceled");
});

elements.openIncidentsCard.addEventListener("click", () => {
  navigateToAllDescriptionsByState("open");
});

elements.createdFromFilter.addEventListener("change", applyFilters);
elements.createdToFilter.addEventListener("change", applyFilters);

initDropdownFilters();
initChannelDonutHover();
loadRepository();
