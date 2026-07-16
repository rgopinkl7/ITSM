const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const fsp = require("fs/promises");
const XLSX = require("xlsx");

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, "data");
const UPLOAD_DIR = path.join(__dirname, "uploads");
const REPOSITORY_FILE = path.join(DATA_DIR, "incidents-repository.json");

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      cb(null, `${timestamp}-${file.originalname}`);
    }
  }),
  fileFilter: (_req, file, cb) => {
    const allowed = [".xlsx", ".xls", ".csv"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
      return;
    }
    cb(new Error("Only .xlsx, .xls, and .csv files are supported."));
  },
  limits: {
    fileSize: 20 * 1024 * 1024
  }
});

function normalizeKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function buildColumnMap(headers) {
  const normalizedHeaders = headers.map((h) => ({
    original: h,
    normalized: normalizeKey(h)
  }));

  const aliases = {
    incidentNumber: ["number", "incident", "incident number", "ticket", "ticket number"],
    serviceOffering: ["service offering", "service", "application", "service name", "u service offering"],
    environment: ["environment", "env", "stage", "instance", "u environment"],
    category: ["category", "incident category", "sub type", "u category"],
    shortDescription: ["short description", "description", "title", "summary", "incident short description"],
    assignee: ["assigned to", "assignee", "assigne", "owner", "resolver", "assigned user"],
    channel: ["channel", "contact type", "opened by channel", "source", "opened via"],
    priority: ["priority", "urgency", "impact priority"],
    state: ["status 1", "state", "status", "incident state"],
    createdAt: ["reported date", "opened at", "opened date", "created at", "created date", "sys created on", "opened", "created"],
    resolvedAt: ["resolved date", "resolved at", "closed at", "updated", "sys updated on", "resolved"],
    closeCode: ["close code", "resolution code", "close reason"],
    slaMet: ["sla met", "made sla", "within sla", "service target breached", "breached", "issue timeline", "issue timelines"],
    reopenCount: ["reopen count", "reopened", "reopen", "reopen_count"]
  };

  const map = {};

  for (const [canonical, options] of Object.entries(aliases)) {
    let matched = null;

    for (const header of normalizedHeaders) {
      const isMatch = options.some((alias) => header.normalized === alias || header.normalized.includes(alias));
      if (isMatch) {
        matched = header.original;
        break;
      }
    }

    map[canonical] = matched;
  }

  const normalizedByOriginal = new Map(normalizedHeaders.map((entry) => [entry.original, entry.normalized]));
  const hasDateSignal = (text) => /date|opened|created|resolved|closed/.test(text);
  const hasBadDateSignal = (text) => /reopen|re opened|month|cw/.test(text);
  const preferredReportedDateHeader = normalizedHeaders.find((entry) => {
    return entry.normalized === "reported date" || entry.normalized.includes("reported date");
  });
  const preferredCategoryHeader = normalizedHeaders.find((entry) => entry.normalized === "category");
  const preferredStatusOneHeader = normalizedHeaders.find((entry) => entry.normalized === "status 1");

  if (preferredCategoryHeader) {
    map.category = preferredCategoryHeader.original;
  }

  if (preferredStatusOneHeader) {
    map.state = preferredStatusOneHeader.original;
  }

  // Hard rule: use Reported Date as Created Date whenever available.
  if (preferredReportedDateHeader) {
    map.createdAt = preferredReportedDateHeader.original;
  }

  if (map.createdAt) {
    const selected = normalizedByOriginal.get(map.createdAt) || "";
    if (hasBadDateSignal(selected) || !hasDateSignal(selected)) {
      const fallback = normalizedHeaders.find((entry) => {
        const n = entry.normalized;
        return (n.includes("reported date") || n.includes("opened at") || n.includes("created at") || n.includes("created date")) && !hasBadDateSignal(n);
      });
      if (fallback) {
        map.createdAt = fallback.original;
      }
    }
  }

  if (map.resolvedAt) {
    const selected = normalizedByOriginal.get(map.resolvedAt) || "";
    if (hasBadDateSignal(selected) || !hasDateSignal(selected)) {
      const fallback = normalizedHeaders.find((entry) => {
        const n = entry.normalized;
        return (n.includes("resolved date") || n.includes("resolved at") || n.includes("closed at")) && !hasBadDateSignal(n);
      });
      if (fallback) {
        map.resolvedAt = fallback.original;
      }
    }
  }

  return map;
}

function looksLikeDateValue(value) {
  if (value === null || value === undefined) {
    return false;
  }

  const str = String(value).trim();
  if (!str) {
    return false;
  }

  const normalized = str.toLowerCase();
  if (["yes", "no", "true", "false", "na", "n/a"].includes(normalized)) {
    return false;
  }

  const numeric = Number(str);
  if (!Number.isNaN(numeric) && numeric > 59) {
    return true;
  }

  return !Number.isNaN(Date.parse(str));
}

function resolveDateValue(primary, row, fallbackColumns) {
  if (looksLikeDateValue(primary)) {
    return primary;
  }

  for (const column of fallbackColumns) {
    if (Object.prototype.hasOwnProperty.call(row, column) && looksLikeDateValue(row[column])) {
      return row[column];
    }
  }

  return primary;
}

function parseBoolLike(value) {
  if (value === null || value === undefined) {
    return null;
  }
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  if (normalized.includes("within service target") || normalized.includes("within sla") || normalized.includes("met")) {
    return true;
  }

  if (normalized.includes("service target breached") || normalized.includes("breached") || normalized.includes("missed")) {
    return false;
  }

  if (["yes", "true", "met", "within sla", "1"].includes(normalized)) {
    return true;
  }
  if (["no", "false", "breached", "missed", "0"].includes(normalized)) {
    return false;
  }
  return null;
}

function normalizeRecord(row, columnMap, index) {
  const get = (key) => {
    const col = columnMap[key];
    if (!col) {
      return "";
    }
    return row[col] ?? "";
  };

  const createdAtSeed = row["Reported Date"] ?? row["Reported On"] ?? row["Opened At"] ?? get("createdAt");
  const createdAtValue = resolveDateValue(createdAtSeed, row, ["Reported Date", "Reported On", "Opened At", "Opened", "Created At", "Created", "sys_created_on"]);
  const resolvedAtValue = resolveDateValue(get("resolvedAt"), row, ["Resolved Date", "Closed At", "Resolved", "sys_updated_on"]);
  const assigneeValue = get("assignee") || row["Assigne"] || row["Assigned To"] || row["Assignee"] || "";
  const slaMetValue = parseBoolLike(get("slaMet"));

  return {
    rowId: index + 1,
    incidentNumber: String(get("incidentNumber")).trim(),
    serviceOffering: String(get("serviceOffering")).trim() || "Unknown",
    environment: String(get("environment")).trim() || "Unknown",
    category: String(get("category")).trim() || "Other",
    shortDescription: String(get("shortDescription")).trim() || "No description",
    assignee: String(assigneeValue).trim() || "Unassigned",
    channel: String(get("channel")).trim() || "Unknown",
    priority: String(get("priority")).trim() || "Unknown",
    state: String(get("state")).trim() || "Unknown",
    createdAt: String(createdAtValue ?? "").trim(),
    resolvedAt: String(resolvedAtValue ?? "").trim(),
    closeCode: String(get("closeCode")).trim(),
    slaMet: slaMetValue,
    reopenCount: Number.parseInt(String(get("reopenCount")).trim(), 10) || 0,
    raw: row
  };
}

function scoreDetailedSheet(headers) {
  const normalizedHeaders = headers.map((header) => normalizeKey(header));
  const requiredSignals = ["incident id", "application", "priority", "status", "reported date", "issue reported source"];
  return requiredSignals.reduce((score, signal) => {
    return score + (normalizedHeaders.some((header) => header.includes(signal)) ? 1 : 0);
  }, 0);
}

function selectWorksheet(workbook) {
  const preferredNames = ["report sheet", "report"];
  const sheetInfos = workbook.SheetNames.map((name) => {
    const worksheet = workbook.Sheets[name];
    const rows = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
    const headers = rows.length ? Object.keys(rows[0]) : [];
    return {
      name,
      worksheet,
      rows,
      headers,
      normalizedName: normalizeKey(name),
      score: scoreDetailedSheet(headers)
    };
  });

  const preferred = sheetInfos.find((info) => preferredNames.includes(info.normalizedName) && info.rows.length);
  if (preferred) {
    return preferred;
  }

  return sheetInfos
    .filter((info) => info.rows.length)
    .sort((a, b) => b.score - a.score || b.rows.length - a.rows.length)[0] || null;
}

function parseWorkbook(filePath) {
  const workbook = XLSX.readFile(filePath, {
    cellDates: false,
    raw: false,
    defval: ""
  });

  const selectedSheet = selectWorksheet(workbook);
  if (!selectedSheet) {
    throw new Error("No worksheet found in file.");
  }

  const { name: sheetName, rows, headers } = selectedSheet;

  if (!rows.length) {
    throw new Error("The uploaded file has no data rows.");
  }

  const normalizedHeaders = headers.map((header) => normalizeKey(header));

  const hasRowLabelsSummary = normalizedHeaders.includes("row labels") && normalizedHeaders.some((header) => header.includes("count of incident"));
  if (hasRowLabelsSummary) {
    throw new Error("Uploaded file appears to be a summary/pivot export (Row Labels). Please upload the detailed Incident_ALL file.");
  }

  const requiredSignals = ["incident id", "application", "priority", "status", "reported date", "issue reported source"];
  const missingSignals = requiredSignals.filter((signal) => !normalizedHeaders.some((header) => header.includes(signal)));
  if (missingSignals.length) {
    throw new Error("Uploaded file does not contain required detailed incident columns. Please upload the full Incident_ALL export.");
  }

  const columnMap = buildColumnMap(headers);
  const incidents = rows.map((row, index) => normalizeRecord(row, columnMap, index));

  return {
    sheet: sheetName,
    rowCount: incidents.length,
    headers,
    mappedColumns: columnMap,
    incidents
  };
}

async function ensureStorage() {
  await fsp.mkdir(DATA_DIR, { recursive: true });
  await fsp.mkdir(UPLOAD_DIR, { recursive: true });

  if (!fs.existsSync(REPOSITORY_FILE)) {
    const seed = {
      updatedAt: null,
      sourceFile: null,
      meta: {
        rowCount: 0,
        sheet: null,
        headers: [],
        mappedColumns: {}
      },
      incidents: []
    };
    await fsp.writeFile(REPOSITORY_FILE, JSON.stringify(seed, null, 2), "utf-8");
  }
}

async function readRepository() {
  const content = await fsp.readFile(REPOSITORY_FILE, "utf-8");
  return JSON.parse(content);
}

async function writeRepository(payload) {
  await fsp.writeFile(REPOSITORY_FILE, JSON.stringify(payload, null, 2), "utf-8");
}

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/data", async (_req, res) => {
  try {
    const repository = await readRepository();
    res.json(repository);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/upload", upload.single("incidentFile"), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "No file uploaded." });
      return;
    }

    const parsed = parseWorkbook(req.file.path);
    const repository = {
      updatedAt: new Date().toISOString(),
      sourceFile: req.file.path,
      meta: {
        rowCount: parsed.rowCount,
        sheet: parsed.sheet,
        headers: parsed.headers,
        mappedColumns: parsed.mappedColumns
      },
      incidents: parsed.incidents
    };

    await writeRepository(repository);

    res.json({
      message: "File uploaded and repository updated successfully.",
      repository
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.use((error, _req, res, _next) => {
  res.status(400).json({ error: error.message || "Unexpected upload error." });
});

ensureStorage()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Dashboard running at http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to initialize storage:", error);
    process.exit(1);
  });
