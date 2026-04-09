/* ═══════════════════════════════════════════════════════════
            FILTRO POR ALUNO - ENVIO DE E-MAIL
         ═══════════════════════════════════════════════════════════ */
const urlParams = new URLSearchParams(window.location.search);
const alunoParam = (
  urlParams.get("aluno") ||
  urlParams.get("token") ||
  urlParams.get("id") ||
  ""
).trim();
let pendingAlunoId = alunoParam ? String(alunoParam) : "";

function aplicarFiltroAutomatico(id) {
  const selector = document.getElementById("student-select");
  if (!selector || !id) return;
  const target = normalizeMatchKey(id);
  // match pela coluna "token" da planilha
  const option = [...selector.options].find(
    (o) => o.value && normalizeMatchKey(o.value) === target,
  );
  if (!option) {
    console.warn("[auto-filtro] token NÃO encontrado:", target);
    return;
  }
  selector.value = option.value;
  selector.dispatchEvent(new Event("change"));
}

/* ═══════════════════════════════════════════════════════════
           CONFIG
        ═══════════════════════════════════════════════════════════ */
const DEFAULT_URL = "";
const STUDENT_CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/YOUR_SHEETS_PUB_ID/pub?output=csv";
const LESSONS_GID = "YOUR_LESSONS_GID";
const OCCURRENCES_GID = "YOUR_OCCURRENCES_GID";
const OCC_PIPE = String.fromCharCode(124);
// Variantes do nome da aba de ocorrências (com e sem acento, com e sem pipe, com e sem ano)
const OCCURRENCES_SHEETS = [
  "ocorrências " + OCC_PIPE + " 2026",
  "ocorrencias " + OCC_PIPE + " 2026",
  "ocorrências" + OCC_PIPE + "2026",
  "ocorrencias" + OCC_PIPE + "2026",
  "ocorrências " + OCC_PIPE + "2026",
  "ocorrencias " + OCC_PIPE + "2026",
  "ocorrências" + OCC_PIPE + " 2026",
  "ocorrencias" + OCC_PIPE + " 2026",
  "ocorrências",
  "ocorrencias",
  "ocorrência",
  "ocorrencia",
  "registros",
  "registro",
];
const COMMON_STUDENT_GIDS = ["0", "1", "2", "3", "4", "5"];
const COMMON_STUDENT_SHEETS = [
  "notas",
  "notas 2026",
  "alunos",
  "turmas",
  "resultados",
];
const LS_KEY = "dashboard_csv_url";

// Colors per activity slot
const SLOT_COLORS = [
  "#e43126", // Bauhaus Red
  "#00aeea", // Bauhaus Cyan (Blue)
  "#fff200", // Bauhaus Yellow
  "#f47920", // Bauhaus Orange
  "#00b140", // Bauhaus Green
  "#ec008c", // Bauhaus Magenta
  "#c8e600", // Bauhaus Lime
  "#005eb8", // Bauhaus Deep Blue
];

/* ═══════════════════════════════════════════════════════════
            STATE
         ═══════════════════════════════════════════════════════════ */
let allStudents = [];
let filteredStudents = [];
let currentStudent = null;
let chartCascata = null;
let allLessons = [];
let allOccurrences = [];
let currentStudentOccurrences = [];
let occurrencesByKey = new Map();
let occurrenceSort = { key: "data", dir: "asc" };
let occurrenceCodeCatalog = new Map();

/* ═══════════════════════════════════════════════════════════
            SUPABASE LOADER
         ═══════════════════════════════════════════════════════════ */
// Ativado quando window.SUPABASE_CONFIG está definido (ex: dashboard - local.html)
async function sbFetch(path) {
  const cfg = window.SUPABASE_CONFIG;
  const res = await fetch(cfg.url + "/rest/v1/" + path, {
    headers: {
      apikey: cfg.key,
      Authorization: "Bearer " + cfg.key,
    },
  });
  if (!res.ok) throw new Error("supabase: " + res.status + " " + (await res.text()));
  return res.json();
}

async function loadDataFromSupabase() {
  statusDot("load");
  try {
    const [discRows, escolaRows, occurrenceCodeRows] = await Promise.all([
      sbFetch("disciplinas?select=*"),
      sbFetch("escolas?select=*"),
      sbFetch("codigos_ocorrencia?select=codigo,descricao&order=codigo").catch((err) => {
        console.warn("catálogo de códigos de ocorrência indisponível:", err);
        return [];
      }),
    ]);
    const discMap = {};
    discRows.forEach((d) => (discMap[d.id] = d.nome));
    const escolaMap = {};
    escolaRows.forEach((e) => (escolaMap[e.id] = e.nome));
    setOccurrenceCodeCatalog(occurrenceCodeRows);
    window._sbDiscMap = discMap;
    window._sbEscolaMap = escolaMap;

    const alunos = await sbFetch(
      "alunos?select=*,turmas(*),notas(*,avaliacoes(*)),resultados_trimestrais(*)&order=id"
    );

    const studentEntries = [];
    for (const a of alunos) {
      const discs = [...new Set((a.notas || []).map((n) => n.disciplina_id).filter(Boolean))];
      if (!discs.length) discs.push(null);

      for (const dId of discs) {
        const notasDisc = (a.notas || []).filter((n) => !dId || n.disciplina_id === dId);
        const resultado = (a.resultados_trimestrais || []).find(
          (r) => r.disciplina_id === dId
        ) || {};
        const turma = a.turmas || {};

        const avaluations = notasDisc.map((n, i) => {
          const av = n.avaliacoes || {};
          return {
            index: i + 1,
            gradeKey: "avaliação " + (i + 1),
            nameKey: null,
            grade: n.nota,
            name: av.nome || "avaliação " + (i + 1),
            codigo: av.id || n.avaliacao_id,
            peso: av.peso || null,
            anexo: av.anexo || null,
          };
        });

        studentEntries.push({
          id: a.id,
          token: a.token || a.id,
          tokenKey: (a.token || a.id || "").toLowerCase().replace(/\s+/g, ""),
          nome: a.nome,
          eac: resultado.eac != null ? resultado.eac : null,
          notaFinal: resultado.nota_final != null ? resultado.nota_final : null,
          observacoes: resultado.observacoes || "",
          melhoria: "",
          performance: "",
          turma: a.turma_id || "",
          ano: turma.ano || "",
          turno: turma.turno || "",
          disciplina: dId ? (discMap[dId] || dId) : "",
          disciplinaId: dId || null,
          resumo: resultado.resumo || "",
          objetivosDominio: [],
          avaluations,
        });
      }
    }

    allStudents = studentEntries.filter((s) => s.nome && !s.nome.startsWith("#"));

    const emptyEl = document.getElementById("empty");
    if (emptyEl) emptyEl.style.display = "none";
    const filterRow = document.getElementById("header-filter-row");
    if (filterRow) filterRow.classList.add("visible");

    setupFilters();
    filteredStudents = [...allStudents];
    fillStudentSelect(filteredStudents);

    const studentSelect = document.getElementById("student-select");
    if (!pendingAlunoId && studentSelect && studentSelect.value) {
      studentSelect.dispatchEvent(new Event("change"));
    }

    if (pendingAlunoId) {
      aplicarFiltroAutomatico(pendingAlunoId);
      pendingAlunoId = "";
    }

    await Promise.all([loadLessonsFromSupabase(), loadOccurrencesFromSupabase()]);
    statusDot("ok");
  } catch (err) {
    console.error(err);
    statusDot("err");
    alert("erro ao carregar dados do supabase:\n" + err.message);
  }
}

async function loadLessonsFromSupabase() {
  allLessons = [];
  try {
    const rows = await sbFetch("aulas?select=*&order=data");
    const discMap = window._sbDiscMap || {};
    const escolaMap = window._sbEscolaMap || {};

    allLessons = rows
      .filter((r) => r.data && r.turma_id)
      .map((r) => ({
        data: r.data || "",
        escola: escolaMap[r.escola_id] || r.escola_id || "",
        disciplina: discMap[r.disciplina_id] || r.disciplina_id || "",
        turno: "",
        ano: r.ano || "",
        turma: r.turma_id || "",
        periodos: r.periodos != null ? String(r.periodos) : "",
        codigo: r.codigo || "",
        codigoOcorrencia: normalizeOccurrenceCode(r.codigo_ocorrencia || ""),
        codigoOcorrenciaLabel: getOccurrenceCodeLabel(r.codigo_ocorrencia || ""),
        habilidades: "",
        objetos: r.objetos_conhecimento || "",
        avaliacao: r.avaliacao_ref || "",
        parecer: r.parecer || "",
        descricao: r.observacao || "",
        anexo: r.material || "",
      }));
    console.log("✓ aulas carregadas do supabase (" + allLessons.length + ")");
  } catch (err) {
    console.error("erro ao carregar aulas do supabase:", err);
  }
  renderCalendar(currentDate);
  if (currentStudent) {
    renderStudentGraph(currentStudent);
    renderLessonCarousel(currentStudent);
  }
}

async function loadOccurrencesFromSupabase() {
  allOccurrences = [];
  try {
    const rows = await sbFetch("ocorrencias?select=*&order=data");

    allOccurrences = rows.map((r, i) => {
      const alunoTerms = parseMultiTermValue(r.aluno_id);
      const alunoLabel = alunoTerms.join(", ");
      const codigoOcorrencia = normalizeOccurrenceCode(r.codigo_ocorrencia || "");
      return {
        id: r.id || "occ-" + i,
        idRaw: alunoLabel,
        idKeyList: alunoTerms.map((term) => normalizeToken(term)).filter(Boolean),
        idMatchKeyList: alunoTerms.map((term) => normalizeMatchKey(term)).filter(Boolean),
        idDigitsList: alunoTerms.map((term) => normalizeDigitsKey(term)).filter(Boolean),
        nomeRaw: alunoLabel,
        nomeKey: normalizeToken(alunoLabel),
        nomeMatchKey: normalizeMatchKey(alunoLabel),
        aluno: alunoLabel,
        data: r.data || "",
        dataKey: dateKeyFromText(r.data || ""),
        categoria: r.categoria || "",
        codigoOcorrencia,
        codigoOcorrenciaLabel: getOccurrenceCodeLabel(codigoOcorrencia),
        ocorrencia: r.descricao || "",
        descricao: r.descricao || "",
        efeito: r.efeito || "",
        situacao: r.situacao || "",
        turma: "",
      };
    });
    console.log(
      "✓ ocorrências carregadas do supabase (" + allOccurrences.length + ")"
    );
  } catch (err) {
    console.error("erro ao carregar ocorrências do supabase:", err);
  }
  if (currentStudent) {
    renderOccurrencesTable(currentStudent);
    renderLessonCarousel(currentStudent);
  }
}

/* ═══════════════════════════════════════════════════════════
            UTILS
         ═══════════════════════════════════════════════════════════ */
function num(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = parseFloat(String(v).replace(",", "."));
  return isNaN(n) ? null : n;
}

function fix(t) {
  if (!t) return "";
  return String(t)
    .replace(/Ã¢/g, "â")
    .replace(/Ã£/g, "ã")
    .replace(/Ã©/g, "é")
    .replace(/Ã¨/g, "è")
    .replace(/Ã­/g, "í")
    .replace(/Ã³/g, "ó")
    .replace(/Ãº/g, "ú")
    .replace(/Ã§/g, "ç")
    .trim();
}

function normalizeTurma(v) {
  return fix(v)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bturma\b/g, "")
    .replace(/\s+/g, "")
    .replace(/[^\w]/g, "");
}

function normalizeToken(v) {
  return fix(v).toLowerCase().replace(/\s+/g, "");
}

function normalizeMatchKey(v) {
  return fix(v)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function normalizeDigitsKey(v) {
  const digits = String(v || "").replace(/\D/g, "");
  if (!digits) return "";
  const trimmed = digits.replace(/^0+/, "");
  return trimmed || digits;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeOccurrenceCode(value) {
  return fix(value || "").trim();
}

function setOccurrenceCodeCatalog(rows) {
  occurrenceCodeCatalog = new Map(
    (rows || [])
      .map((row) => ({
        codigo: normalizeOccurrenceCode(row.codigo),
        descricao: fix(row.descricao || ""),
      }))
      .filter((row) => row.codigo)
      .map((row) => [row.codigo, row])
  );
}

function getOccurrenceCodeMeta(code) {
  const codigo = normalizeOccurrenceCode(code);
  if (!codigo) return null;
  return occurrenceCodeCatalog.get(codigo) || { codigo, descricao: "" };
}

function getOccurrenceCodeLabel(code) {
  const meta = getOccurrenceCodeMeta(code);
  if (!meta) return "";
  return meta.descricao ? `${meta.codigo} - ${meta.descricao}` : meta.codigo;
}

function getOccurrenceCodeBadgeMarkup(code, className = "occ-code-badge") {
  const meta = getOccurrenceCodeMeta(code);
  if (!meta) return "";
  const title = meta.descricao ? `${meta.codigo} - ${meta.descricao}` : meta.codigo;
  return `<span class="${className}" title="${escapeHtml(title)}">${escapeHtml(meta.codigo)}</span>`;
}

function parseMultiTermValue(value) {
  if (Array.isArray(value)) {
    return value.flatMap((item) => parseMultiTermValue(item));
  }
  const raw = fix(value || "").trim();
  if (!raw) return [];
  const normalized = raw.replace(/^\{/, "").replace(/\}$/, "");
  return normalized
    .split(/[;,|\n]+/)
    .map((item) => fix(item).replace(/^"|"$/g, "").trim())
    .filter(Boolean);
}

function normalizeCsvUrl(rawUrl) {
  const raw = String(rawUrl || "").trim();
  if (!raw) return "";

  // Accept pasted text that contains a URL among other words.
  const embedded = raw.match(/(https?:\/\/[^\s]+|www\.[^\s]+)/i);
  let candidate = embedded ? embedded[1] : raw;
  candidate = candidate.replace(/^<|>$/g, "").trim();
  if (/^www\./i.test(candidate)) candidate = `https://${candidate}`;

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;
    const publishedMatch = path.match(
      /\/spreadsheets\/d\/e\/([a-zA-Z0-9-_]+)\/pub(?:html)?$/,
    );

    if (host.includes("docs.google.com") && publishedMatch) {
      const publishedUrl = new URL(parsed.toString());
      publishedUrl.pathname = `/spreadsheets/d/e/${publishedMatch[1]}/pub`;
      publishedUrl.searchParams.set("output", "csv");
      if (
        !publishedUrl.searchParams.get("gid") &&
        !publishedUrl.searchParams.get("sheet")
      ) {
        publishedUrl.searchParams.set("gid", "0");
      }
      if (publishedUrl.searchParams.get("sheet")) {
        publishedUrl.searchParams.delete("single");
      } else {
        publishedUrl.searchParams.set("single", "true");
      }
      return publishedUrl.toString();
    }

    // Already a CSV-ish endpoint, keep as-is.
    if ((parsed.searchParams.get("output") || "").toLowerCase() === "csv")
      return parsed.toString();
    if ((parsed.searchParams.get("format") || "").toLowerCase() === "csv")
      return parsed.toString();
    if (
      (parsed.searchParams.get("tqx") || "").toLowerCase().includes("out:csv")
    )
      return parsed.toString();

    // Convert common Google Sheets share/edit links to CSV export URL.
    if (host.includes("docs.google.com") && path.includes("/spreadsheets/d/")) {
      const m = path.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (m && m[1]) {
        const gidFromSearch = parsed.searchParams.get("gid");
        const gidFromHash = (parsed.hash.match(/gid=(\d+)/i) || [])[1];
        const gid = gidFromSearch || gidFromHash || "0";
        return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${gid}`;
      }
    }

    return parsed.toString();
  } catch {
    return candidate;
  }
}

function isValidHttpUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function pushUniqueUrl(list, url) {
  if (!url || list.includes(url)) return;
  list.push(url);
}

function isGoogleSheetsLikeUrl(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return (
      host.includes("docs.google.com") ||
      host.includes("googleusercontent.com")
    );
  } catch {
    return false;
  }
}

function toCodeTabsProxyUrl(url) {
  const raw = String(url || "");
  const queryIndex = raw.indexOf("?");
  if (queryIndex === -1) {
    return `https://api.codetabs.com/v1/proxy/?quest=${raw}`;
  }
  const base = raw.slice(0, queryIndex);
  const query = raw.slice(queryIndex);
  return `https://api.codetabs.com/v1/proxy/?quest=${base}${encodeURIComponent(query)}`;
}

function unwrapFetchedText(_sourceName, text) {
  return String(text || "");
}

function looksLikeHtmlPayload(text) {
  const sample = String(text || "")
    .trim()
    .slice(0, 500)
    .toLowerCase();
  return (
    sample.startsWith("<!doctype html") ||
    sample.startsWith("<html") ||
    sample.includes("<head") ||
    sample.includes("<body")
  );
}

function splitTokens(text) {
  return String(text || "")
    .split(/[;,\n·|]+/)
    .map((s) => fix(s))
    .filter(Boolean);
}

function dateKeyFromText(text) {
  const raw = String(text || "").trim();
  if (!raw) return "";
  const isoMatch = raw.match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = String(parseInt(isoMatch[2], 10)).padStart(2, "0");
    const day = String(parseInt(isoMatch[3], 10)).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  const m = raw.match(/(\d{1,2})\D+(\d{1,2})(?:\D+(\d{2,4}))?/);
  if (!m) return "";
  const day = String(parseInt(m[1], 10)).padStart(2, "0");
  const month = String(parseInt(m[2], 10)).padStart(2, "0");
  let year = m[3] ? parseInt(m[3], 10) : new Date().getFullYear();
  if (year < 100) year += 2000;
  return `${year}-${month}-${day}`;
}

function dateTimeValue(text) {
  const raw = String(text || "");
  const m = raw.match(/(\d{1,2})\D+(\d{1,2})(?:\D+(\d{2,4}))?/);
  if (!m) return null;
  const day = parseInt(m[1], 10);
  const month = parseInt(m[2], 10) - 1;
  let year = m[3] ? parseInt(m[3], 10) : new Date().getFullYear();
  if (year < 100) year += 2000;
  let hour = 0;
  let min = 0;
  const t = raw.match(/(\d{1,2})\s*[:h]\s*(\d{2})/i);
  if (t) {
    hour = parseInt(t[1], 10);
    min = parseInt(t[2], 10);
  }
  return new Date(year, month, day, hour, min).getTime();
}

function col(row, candidates) {
  for (const c of candidates) {
    const norm = c
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
    for (const k in row) {
      const kn = k
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
      if (kn === norm) return k;
    }
  }
  for (const c of candidates) {
    const norm = c
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
    for (const k in row) {
      const kn = k
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
      if (kn.includes(norm)) return k;
    }
  }
  return null;
}

function colExact(row, pattern) {
  // Find column whose normalized name matches pattern (regex or string)
  const re = pattern instanceof RegExp ? pattern : new RegExp(pattern, "i");
  for (const k in row) {
    const kn = k
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
    if (re.test(kn)) return k;
  }
  return null;
}

function setText(id, v) {
  const el = document.getElementById(id);
  if (el) el.textContent = v;
}

function statusDot(cls) {
  const d = document.getElementById("status-dot");
  if (!d) return;
  d.className = "";
  if (cls) d.classList.add(cls);
}

function setStudentHeading(student) {
  const heroTitle = document.getElementById("dash-hero-title");
  const heroSub = document.getElementById("dash-hero-sub");
  const heroEye = document.getElementById("dash-hero-eyebrow");
  const legacyHeader = document.getElementById("student-header");
  const legacyName = document.getElementById("student-name");
  const legacyMeta = document.getElementById("student-meta");

  if (!student) {
    if (heroTitle) heroTitle.textContent = "dashboard de desempenho";
    if (heroSub) {
      heroSub.textContent =
        "selecione um aluno para ver o relatório individual.";
    }
    if (heroEye) heroEye.textContent = "professor gabriel · geografia";
    if (legacyName) legacyName.textContent = "—";
    if (legacyMeta) legacyMeta.textContent = "—";
    if (legacyHeader) legacyHeader.classList.remove("visible");
    return;
  }

  const metaParts = [];
  if (student.disciplina) {
    metaParts.push(student.disciplina);
  } else {
    if (student.turma) metaParts.push(`turma ${student.turma}`);
    if (student.ano) metaParts.push(`${student.ano}º ano`);
  }
  if (student.turno) metaParts.push(student.turno);
  if (student.performance) metaParts.push(student.performance);
  const metaText = metaParts.join(" · ") || "";

  if (heroTitle) heroTitle.textContent = student.nome;
  if (heroSub) heroSub.textContent = metaText;
  if (heroEye) heroEye.textContent = "professor gabriel · geografia";
  if (legacyName) legacyName.textContent = student.nome;
  if (legacyMeta) legacyMeta.textContent = metaText || "—";
  if (legacyHeader) legacyHeader.classList.add("visible");


}

function setEmptyState(show) {
  const empty = document.getElementById("empty");
  if (empty) empty.style.display = show ? "flex" : "none";
  const filters = document.getElementById("header-filter-row");
  if (filters) {
    if (show) filters.classList.remove("visible");
    else filters.classList.add("visible");
  }
  if (show) {
    setStudentHeading(null);
    const content = document.getElementById("content");
    if (content) content.classList.remove("visible");
  }
}

function resetDashboard() {
  allStudents = [];
  filteredStudents = [];
  currentStudent = null;
  allLessons = [];
  allOccurrences = [];
  currentStudentOccurrences = [];
  occurrencesByKey = new Map();
  occurrenceSort = { key: "data", dir: "asc" };
  if (chartCascata) {
    chartCascata.destroy();
    chartCascata = null;
  }
  fillSelect("sel-turma", []);
  fillSelect("sel-ano", []);
  fillSelect("sel-turno", []);
  fillStudentSelect([]);
  setEmptyState(true);
  renderOccurrencesTable(null);
  statusDot("");

}

// pct: 0–1, fraction of max possible for this activity (grade / maxPossible)
function perfClass(pct) {
  if (pct === null || pct === undefined) return "";
  if (pct >= 0.80) return "perf-vhigh";
  if (pct >= 0.60) return "perf-high";
  if (pct >= 0.40) return "perf-mid";
  return "perf-low";
}

function perfColor(pct) {
  if (pct >= 0.80) return "var(--primitive-green)";
  if (pct >= 0.60) return "var(--primitive-cyan)";
  if (pct >= 0.40) return "var(--primitive-orange)";
  return "var(--primitive-red)";
}

function perfFillColor(pct) {
  if (pct >= 0.80) return "var(--primitive-green)";
  if (pct >= 0.60) return "var(--primitive-cyan)";
  if (pct >= 0.40) return "var(--primitive-orange)";
  return "var(--primitive-red)";
}

function pastelFillColor(pct) {
  if (pct >= 0.80) return "var(--success)";
  if (pct >= 0.60) return "var(--success-light)";
  if (pct >= 0.40) return "var(--warn-mid)";
  if (pct >= 0.20) return "var(--danger)";
  return "var(--danger-dark)";
}

function pastelFillGradient(pct) {
  if (pct === null) return "transparent";
  const c = pastelFillColor(pct);
  return `linear-gradient(to top, color-mix(in srgb, ${c} 10%, transparent), color-mix(in srgb, ${c} 90%, transparent))`;
}

/* ═══════════════════════════════════════════════════════════
            DATA PROCESSING
         ═══════════════════════════════════════════════════════════ */
function processRows(rows) {
  if (!rows.length) return [];
  const r0 = rows[0];

  const cEst =
    Object.keys(r0).find((k) => String(k).trim() === "aluno") ||
    col(r0, ["estudante", "aluno", "nome"]);
  const cId = col(r0, [
    "id",
    "id aluno",
    "id estudante",
    "id do aluno",
    "matricula",
    "matrícula",
    "ra",
    "registro",
  ]);
  const cToken =
    colExact(r0, /^token$/i) ||
    col(r0, ["token", "token aluno", "token estudante", "chave"]);
  const cEac = col(r0, ["eac"]);
  const cNF = col(r0, ["nota final", "notafinal"]);
  const cObs = col(r0, ["observações", "observacoes"]);
  const cMelh = col(r0, ["<>", "melhoria"]);
  const cPerf = col(r0, ["nota final a.", "performance"]);
  const cTurma = col(r0, ["turma"]);
  const cAno = col(r0, ["ano"]);
  const cTurno = col(r0, ["turno"]);
  const cDisc = col(r0, ["disciplina", "materia", "matéria", "subject"]);
  const cResumo = col(r0, ["resumo"]);

  const normHeader = (h) =>
    String(h || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  const listCols = Object.keys(r0);
  const getHeaderIndexToken = (h) => {
    const m = normHeader(h).match(/\d+/);
    return m ? m[0] : "";
  };
  const splitListValues = (txt) =>
    String(txt || "")
      .split(/\n|;|\|/)
      .map((s) => fix(s))
      .filter(Boolean);

  const objetivoCols = listCols.filter((k) => {
    const kn = normHeader(k);
    return (
      (kn.includes("objetivo") || kn.includes("aprendizagem")) &&
      !kn.includes("avaliacao") &&
      !kn.includes("codigo") &&
      !kn.includes("dominio") &&
      !kn.includes("nivel")
    );
  });
  const dominioCols = listCols.filter((k) => {
    const kn = normHeader(k);
    return (
      kn.includes("dominio") ||
      (kn.includes("nivel") &&
        (kn.includes("objetivo") ||
          kn.includes("aprendizagem") ||
          kn.includes("dominio")))
    );
  });
  const objetivosMeta = objetivoCols.map((objKey, i) => {
    const idx = getHeaderIndexToken(objKey);
    let domKey = null;
    if (idx)
      domKey = dominioCols.find((d) => getHeaderIndexToken(d) === idx) || null;
    if (!domKey && dominioCols.length === 1) domKey = dominioCols[0];
    if (!domKey && dominioCols[i]) domKey = dominioCols[i];
    return { objKey, domKey };
  });

  // Detect dynamic assessments: "avaliação N" and "nome av. N" and "código av. N" / "peso av. N"
  const avalKeys = Object.keys(r0).filter((k) => {
    const kn = k
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
    return /avalia[cç][aã]o\s*\d+/i.test(kn);
  });

  // Sort by number
  avalKeys.sort((a, b) => {
    const na = parseInt((a.match(/\d+/) || ["0"])[0]);
    const nb = parseInt((b.match(/\d+/) || ["0"])[0]);
    return na - nb;
  });

  // For each assessment key, find corresponding "nome av. N", "código av. N", "peso av. N"
  const headerEntries = Object.keys(r0).map((key) => {
    const raw = key
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
    const loose = raw
      .replace(/[^\w]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const nums = (raw.match(/\d+/g) || [])
      .map((n) => parseInt(n, 10))
      .filter((n) => !Number.isNaN(n));
    return { key, raw, loose, nums };
  });

  const assessments = avalKeys.map((ak) => {
    const idx = parseInt((ak.match(/\d+/) || ["0"])[0], 10) || 0;
    const hasIdx = (e) => e.nums.includes(idx);
    const hasAnyWord = (e, words) =>
      words.some((w) => e.raw.includes(w) || e.loose.includes(w));
    const hasAvWord = (e) =>
      e.raw.includes("av") || e.raw.includes("avaliacao");

    const pickCol = (words) => {
      // 1) canonical: "<campo> av <N>"
      const strict = headerEntries.find(
        (e) =>
          hasIdx(e) &&
          hasAnyWord(e, words) &&
          hasAvWord(e) &&
          words.some((w) => e.raw.startsWith(w)),
      );
      if (strict) return strict.key;

      // 2) flexible: any header with exact N + semantic token
      const loose = headerEntries.find(
        (e) => hasIdx(e) && hasAnyWord(e, words),
      );
      return loose ? loose.key : null;
    };

    const nomeKey = pickCol(["nome", "name"]);
    const codigoKey = pickCol(["codigo", "cod", "code"]);
    const pesoKey = pickCol(["peso", "weight", "max"]);
    const anexoKey = pickCol(["anexo", "link"]);

    return {
      gradeKey: ak,
      nameKey: nomeKey || null,
      codigoKey: codigoKey || null,
      pesoKey: pesoKey || null,
      anexoKey: anexoKey || null,
      index: idx,
    };
  });

  return rows
    .map((row) => {
      const nome = fix(row[cEst]) || "desconhecido";
      const idRaw = fix(cId ? row[cId] : "");
      const token = fix(cToken ? row[cToken] : "") || idRaw || nome;
      const id = idRaw || token || nome;
      const tokenKey = normalizeToken(token);
      // Log primeiros alunos para diagnóstico
      if (rows.indexOf(row) < 3)
        console.log(
          "[processRows] aluno:",
          nome,
          "| token:",
          token,
          "| id:",
          id,
          "| tokenKey:",
          tokenKey,
        );

      // Build assessments array for this student
      const avaluations = assessments.map((av) => {
        const grade = num(row[av.gradeKey]);
        const pesoVal = av.pesoKey ? num(row[av.pesoKey]) : null;
        // peso fallback: if not in row, try from header row (same for all students)
        const peso =
          pesoVal !== null ? pesoVal : av.pesoKey ? num(r0[av.pesoKey]) : null;
        const codigo = av.codigoKey
          ? fix(row[av.codigoKey]) || fix(r0[av.codigoKey])
          : null;
        const nomeAv = av.nameKey
          ? fix(row[av.nameKey]) || fix(r0[av.nameKey])
          : null;
        const anexo = av.anexoKey ? (row[av.anexoKey] || "").trim() : null;
        return {
          index: av.index,
          gradeKey: av.gradeKey,
          nameKey: av.nameKey,
          grade,
          name: nomeAv || `avaliação ${av.index}`,
          codigo: codigo || null,
          peso: peso || null,
          anexo: anexo || null,
        };
      });

      const objetivosDominio = [];
      objetivosMeta.forEach((meta) => {
        const rawObjetivo = fix(row[meta.objKey]);
        if (!rawObjetivo) return;
        const rawDominio = meta.domKey ? fix(row[meta.domKey]) : "";
        const objetivos = splitListValues(rawObjetivo);
        const dominios = splitListValues(rawDominio);
        if (objetivos.length > 1) {
          objetivos.forEach((obj, i) => {
            objetivosDominio.push({
              objetivo: obj,
              dominio: dominios[i] || dominios[0] || "",
            });
          });
        } else {
          objetivosDominio.push({
            objetivo: objetivos[0] || rawObjetivo,
            dominio: dominios[0] || rawDominio || "",
          });
        }
      });

      return {
        id,
        token,
        tokenKey,
        nome,
        eac: num(row[cEac]),
        notaFinal: num(row[cNF]),
        observacoes: fix(row[cObs]),
        melhoria: fix(row[cMelh]),
        performance: fix(row[cPerf]),
        turma: fix(row[cTurma]),
        ano: fix(row[cAno]),
        turno: fix(row[cTurno]),
        disciplina: cDisc ? fix(row[cDisc]) : null,
        resumo: cResumo ? fix(row[cResumo]) : "",
        objetivosDominio,
        avaluations,
      };
    })
    .filter(
      (s) => s.nome && s.nome !== "desconhecido" && !s.nome.startsWith("#"),
    );
}

/* ═══════════════════════════════════════════════════════════
            FILTERS
         ═══════════════════════════════════════════════════════════ */
function fillSelect(id, values) {
  const sel = document.getElementById(id);
  if (!sel) return;
  while (sel.options.length > 1) sel.remove(1);
  [...values].sort().forEach((v) => {
    const o = document.createElement("option");
    o.value = o.textContent = v;
    sel.appendChild(o);
  });
}

function setupFilters() {
  fillSelect("sel-turno", [
    ...new Set(allStudents.map((s) => s.turno).filter(Boolean)),
  ]);
  fillSelect("sel-ano", [
    ...new Set(allStudents.map((s) => s.ano).filter(Boolean)),
  ]);
  fillSelect("sel-turma", [
    ...new Set(allStudents.map((s) => s.turma).filter(Boolean)),
  ]);
}

function getFiltered() {
  const turmaEl = document.getElementById("sel-turma");
  const anoEl = document.getElementById("sel-ano");
  const turnoEl = document.getElementById("sel-turno");
  const turma = turmaEl ? turmaEl.value : "";
  const ano = anoEl ? anoEl.value : "";
  const turno = turnoEl ? turnoEl.value : "";
  return allStudents.filter(
    (s) =>
      (!turma || s.turma === turma) &&
      (!ano || s.ano === ano) &&
      (!turno || s.turno === turno),
  );
}

function fillStudentSelect(data) {
  const sel = document.getElementById("student-select");
  if (!sel) return;
  const previousValue = normalizeToken(
    sel.value || currentStudent?.tokenKey || currentStudent?.token || "",
  );
  let restoredValue = "";
  while (sel.options.length > 1) sel.remove(1);
  [...data]
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .forEach((s) => {
      const o = document.createElement("option");
      o.value = String(s.tokenKey || s.token || s.id || s.nome);
      o.textContent = s.token
        ? `${s.nome.toLowerCase()} (${s.token})`
        : s.nome.toLowerCase();
      if (!restoredValue && previousValue && normalizeToken(o.value) === previousValue) {
        restoredValue = o.value;
      }
      sel.appendChild(o);
    });
  sel.value = restoredValue || "";
}

function onFilterChange() {
  filteredStudents = getFiltered();
  fillStudentSelect(filteredStudents);
  currentStudent = null;
  setStudentHeading(null);
  const contentEl = document.getElementById("content");
  if (contentEl) contentEl.classList.remove("visible");
  renderOccurrencesTable(null);
}

/* ═══════════════════════════════════════════════════════════
            RENDER STUDENT
         ═══════════════════════════════════════════════════════════ */
function renderStudent(student) {
  currentStudent = student;
  setStudentHeading(student);

  // Clear lesson panel for new student
  hideLessonPanel();

  const contentVis = document.getElementById("content");
  if (contentVis) contentVis.classList.add("visible");

  // Build activity list: assessments
  const activities = [...student.avaluations];

  renderNotasGrid(student, activities);
  renderCarousel(student, activities);
  renderCascata(student, activities);
  renderResumo(student);
  renderObjetivos(student);
  renderObs(student);

  // Atualizar calendário com as aulas da turma do estudante
  renderCalendar(currentDate);

  // Renderizar grafo de aulas da turma
  renderStudentGraph(student);

  // Renderizar ocorrências do aluno
  renderOccurrencesTable(student);

  // Renderizar carrossel de aulas da turma
  renderLessonCarousel(student);


}

/* ═══════════════════════════════════════════════════════════
            GRAFO DE AULAS — Força Dirigida
         ═══════════════════════════════════════════════════════════ */
let dashGraphInstance = null;
let dashActiveNode = null;

function openNodeReport() {
  if (!dashActiveNode || !dashActiveNode.fullLesson) return;
  showLessonPanel([dashActiveNode.fullLesson]);
}

function lessonsToGraph(lessonRows) {
  const norm = (s) => (s || "").trim();
  const nodeMap = new Map();
  const edges = [];
  const edgeSet = new Set();
  let nextId = 0;

  const upsert = (type, value, extra = {}) => {
    if (!value) return null;
    const key = `${type}::${value}`;
    if (!nodeMap.has(key)) {
      nodeMap.set(key, { id: nextId++, type, label: value, ...extra });
    } else {
      Object.assign(nodeMap.get(key), extra);
    }
    return nodeMap.get(key);
  };

  const addEdge = (a, b, type) => {
    if (!a || !b || a.id === b.id) return;
    const key = [Math.min(a.id, b.id), Math.max(a.id, b.id), type].join("|");
    if (!edgeSet.has(key)) {
      edgeSet.add(key);
      edges.push({ source: a.id, target: b.id, type });
    }
  };

  const disciplinaColorMap = {
    geografia: "#4137ff",
    sociologia: "#e6001a",
  };

  lessonRows.forEach((row) => {
    const codigo = norm(row.codigo);
    const disc = norm(row.disciplina);

    // Split objects and skills if they are joined strings
    const objetosRaw = row.objetos || "";
    const objetos = objetosRaw
      .split(/[·;,\n]+/)
      .map(norm)
      .filter(Boolean);

    const habsRaw = row.habilidades || "";
    const habs = habsRaw
      .split(/[·;,\n]+/)
      .map(norm)
      .filter(Boolean);

    const aval = norm(row.avaliacao);
    const material = norm(row.anexo);

    if (!codigo) return;

    const discKey = disc
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    const nodeColor = disciplinaColorMap[discKey] || "#b1b1b1";

    const codigoNode = upsert("codigo", codigo, {
      disciplina: disc,
      color: nodeColor,
      fullLesson: row,
    });

    objetos.forEach((obj) => {
      const objNode = upsert("objeto", obj);
      addEdge(codigoNode, objNode, "codigo-objeto");
    });

    habs.forEach((h) => {
      const habNode = upsert("habilidade", h);
      addEdge(codigoNode, habNode, "codigo-habilidade");
    });

    if (aval) {
      const avalNode = upsert("avaliacao", aval);
      addEdge(codigoNode, avalNode, "codigo-avaliacao");
    }
    if (material) {
      const matNode = upsert("material", material);
      addEdge(codigoNode, matNode, "codigo-material");
    }
  });

  return { nodes: Array.from(nodeMap.values()), edges };
}

function resizeGraphToCalendar() {
  const box = document.getElementById("grafo-box");
  if (!box) return;
  const size = box.offsetWidth;
  const calBox = document.getElementById("calendar-box");
  const calHeight = calBox ? calBox.offsetHeight : 0;
  const graphHeight = calHeight || size;
  box.style.height = graphHeight + "px";
  if (dashGraphInstance) {
    dashGraphInstance.width(size).height(graphHeight);
  }
}

function renderStudentGraph(student) {
  const empty = document.getElementById("grafo-empty");
  const legend = document.getElementById("grafo-legend");
  const container = document.getElementById("grafo-container");
  const infoPanel = document.getElementById("grafo-info-panel");
  if (!empty || !legend || !container || !infoPanel) return;
  resizeGraphToCalendar();

  // Destroy previous instance
  if (dashGraphInstance) {
    try {
      dashGraphInstance._destructor && dashGraphInstance._destructor();
    } catch (e) { }
    container.innerHTML = "";
    dashGraphInstance = null;
  }
  infoPanel.style.display = "none";
  dashActiveNode = null;

  if (!allLessons.length || !student.turma) {
    empty.style.display = "flex";
    legend.style.display = "none";
    return;
  }

  const studentTurma = normalizeTurma(student.turma);
  const filtered = allLessons.filter(
    (l) => normalizeTurma(l.turma) === studentTurma,
  );

  if (!filtered.length) {
    empty.style.display = "flex";
    empty.querySelector("span").textContent =
      "nenhuma aula encontrada para esta turma";
    legend.style.display = "none";
    return;
  }

  const { nodes, edges } = lessonsToGraph(filtered);

  empty.style.display = "none";
  legend.style.display = "flex";

  // Compute degree for sizing
  nodes.forEach((n) => {
    n.__deg = edges.filter(
      (e) =>
        (e.source?.id ?? e.source) === n.id ||
        (e.target?.id ?? e.target) === n.id,
    ).length;
  });

  const box = document.getElementById("grafo-box");
  const size = box.offsetWidth;
  const calBox = document.getElementById("calendar-box");
  const calHeight = calBox ? calBox.offsetHeight : 0;
  const graphHeight = calHeight || size;
  box.style.height = graphHeight + "px";

  const TYPE_CFG = {
    codigo: { color: "#b1b1b1", r: 7 },
    objeto: { color: "#f77216", r: 5 },
    habilidade: { color: "#f97316", r: 5 },
    avaliacao: { color: "#a855f7", r: 5 },
    material: { color: "#0D9E8A", r: 5 },
  };

  const updateInfoPos = () => {
    if (!dashActiveNode || !dashGraphInstance) return;
    const screenPos = dashGraphInstance.graph2ScreenCoords(
      dashActiveNode.x,
      dashActiveNode.y,
    );
    infoPanel.style.left = `${screenPos.x + 10}px`;
    infoPanel.style.top = `${screenPos.y + 10}px`;
  };

  const textColor =
    getComputedStyle(document.documentElement)
      .getPropertyValue("--text")
      .trim() || "#374151";

  dashGraphInstance = ForceGraph()(container)
    .width(size)
    .height(graphHeight)
    .backgroundColor("transparent")
    .nodeId("id")
    .nodeLabel((n) => `${n.type}: ${n.label}`.toLowerCase())
    .nodeCanvasObject((node, ctx, gs) => {
      const cfg = TYPE_CFG[node.type] || { color: "#b1b1b1", r: 5 };
      const r = cfg.r + (node.__deg || 0) * 0.3;
      const color =
        node.type === "codigo" ? node.color || cfg.color : cfg.color;

      ctx.beginPath();
      if (node.type === "objeto") {
        ctx.rect(node.x - r, node.y - r, r * 2, r * 2);
      } else if (node.type === "habilidade") {
        ctx.moveTo(node.x, node.y - r);
        ctx.lineTo(node.x + r * 0.9, node.y + r * 0.6);
        ctx.lineTo(node.x - r * 0.9, node.y + r * 0.6);
        ctx.closePath();
      } else {
        ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
      }
      ctx.fillStyle = color;
      ctx.fill();

      // Rótulos desaparecem ao dar zoom out
      if (gs >= 0.9) {
        const fontSize = 14 / gs; // Mantém o tamanho visual próximo de 10px independente do zoom
        const maxLen = 20;
        let lbl = (node.label || "").toLowerCase();
        lbl = lbl.length > maxLen ? lbl.slice(0, maxLen) + "…" : lbl;

        ctx.font = `${fontSize}px Manrope, sans-serif`;
        ctx.fillStyle = textColor;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(lbl, node.x, node.y + r + 2 + 6 / gs);
      }
    })
    .nodeCanvasObjectMode(() => "replace")
    .linkColor(() => "var(--border)")
    .linkWidth(1)
    .d3Force("charge", d3.forceManyBody().strength(-150))
    .d3Force(
      "link",
      d3
        .forceLink()
        .id((d) => d.id)
        .distance(70),
    )
    .d3Force("collision", d3.forceCollide(18))
    .onNodeClick((node) => {
      dashActiveNode = node;
      document.getElementById("grafo-info-type").textContent = node.type;
      document.getElementById("grafo-info-title").textContent = node.label;

      const reportBtn = document.getElementById("grafo-report-container");
      if (node.type === "codigo" && node.fullLesson) {
        reportBtn.style.display = "block";
      } else {
        reportBtn.style.display = "none";
      }

      infoPanel.style.display = "flex";
      updateInfoPos();
    })
    .onBackgroundClick(() => {
      infoPanel.style.display = "none";
      dashActiveNode = null;
    })
    .onZoom(updateInfoPos)
    .onEngineTick(updateInfoPos)
    .onNodeHover((node) => {
      container.style.cursor = node ? "pointer" : "default";
    });

  dashGraphInstance.graphData({ nodes, links: edges });
  dashGraphInstance.centerAt(0, 0);
  setTimeout(() => {
    if (dashGraphInstance && nodes.length) {
      dashGraphInstance.zoomToFit(500, 20);
    }
  }, 50);
}

function renderLessonCarousel(student) {
  const carousel = document.getElementById("lesson-carousel");
  const section = document.getElementById("lesson-carousel-section");
  if (!carousel || !section) return;
  carousel.innerHTML = "";
  buildOccurrencesIndex(student);

  if (!allLessons.length || !student.turma) {
    section.style.display = "none";
    return;
  }

  const studentTurma = normalizeTurma(student.turma);
  let filtered = allLessons.filter(
    (l) => normalizeTurma(l.turma) === studentTurma,
  );

  filtered = filtered.sort((a, b) => {
    const parseDate = (d) => {
      if (!d) return Infinity;
      const pts = d.split("/");
      return new Date(pts[2] || 2026, (pts[1] || 1) - 1, pts[0] || 1).getTime();
    };
    return parseDate(a.data) - parseDate(b.data);
  });

  if (!filtered.length) {
    section.style.display = "none";
    return;
  }

  section.style.display = "block";

  filtered.forEach((lesson) => {
    const card = document.createElement("div");
    card.className = "lesson-card reveal";

    const occs = getOccurrencesForLesson(lesson);
    if (occs.length) card.classList.add("has-occurrence");
    const occHtml = occs.length
      ? `
                                 <div class="lc-detail-item"><strong>ocorrências:</strong></div>
                                 ${occs.map((o) => `<div class="lc-detail-item occ-item">${o.ocorrencia || o.descricao || "ocorrência vazia"}</div>`).join("")}
                             `
      : "";

    const color = discColor(lesson.disciplina);
    const title = lesson.codigo || lesson.disciplina || "aula";
    const dateStr = lesson.data || "—";
    const hasOcc = occs.length > 0;
    const occurrenceCodeMarkup = lesson.codigoOcorrencia
      ? getOccurrenceCodeBadgeMarkup(lesson.codigoOcorrencia, "lesson-occurrence-badge")
      : "";

    card.innerHTML = `
                     <div class="cc-inner">
                         <div class="cc-front">
                             <div class="cc-fill" style="height: 100%;"></div>
                             <div class="cc-content" style="pointer-events: none;">
                                 ${occurrenceCodeMarkup}
                                 <span class="cc-label" style="font-size: 12px; font-weight: 700;">${lesson.disciplina || "disciplina"}</span>
                                 <h3 class="cc-name" style="font-size: 20px; position:absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); margin: 0; width: 100%; text-align: center;">${title}</h3>
                                 <div style="font-size: 12px; position: absolute; bottom: 10%; left: 50%; transform: translateX(-50%); font-weight: 700; color: var(--text-muted); opacity: 0.8; width: 100%; text-align: center;">${dateStr}</div>
                             </div>
                         </div>
                         <div class="cc-back" style="padding: 10%; justify-content: flex-start; align-items: flex-start; gap: 5px;">
                             <div class="lc-back-title">aula ${lesson.codigo}, em ${lesson.data}</div>
                             <div class="lc-details">
                                 ${lesson.codigoOcorrenciaLabel ? `<div class="lc-detail-item"><strong>ocorrência:</strong> ${lesson.codigoOcorrenciaLabel}</div>` : ""}
                                 ${lesson.avaliacao ? `<div class="lc-detail-item"><strong>avaliação:</strong> ${lesson.avaliacao}</div>` : ""}
                                 ${lesson.parecer ? `<div class="lc-detail-item"><strong>parecer:</strong> ${lesson.parecer}</div>` : ""}
                                 ${lesson.habilidades ? `<div class="lc-detail-item"><strong>habilidades:</strong> ${lesson.habilidades}</div>` : ""}
                                 ${lesson.objetos ? `<div class="lc-detail-item"><strong>objetos:</strong> ${lesson.objetos}</div>` : ""}
                                 ${occHtml}
                                 ${lessonReportUrl(lesson) ? `<a href="${lessonReportUrl(lesson)}" class="cc-preview-btn" style="margin-top:8px" onclick="event.stopPropagation()"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 12h6M12 9v6M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/></svg> acessar relatório</a>` : ""}
                             </div>
                         </div>
                     </div>
                 `;

    const fill = card.querySelector(".cc-fill");
    const label = card.querySelector(".cc-label");
    if (hasOcc) {
      const st = getComputedStyle(document.documentElement);
      const dangerDark =
        st.getPropertyValue("--danger-dark").trim() || "#c0392b";
      if (fill) {
        fill.style.background = dangerDark;
        fill.style.borderTop = `4px solid ${dangerDark}`;
      }
      const titleEl = card.querySelector(".cc-name");
      const dateEl = card.querySelector(".cc-content > div");
      if (label) label.style.color = "rgba(255,255,255,0.9)";
      if (titleEl) titleEl.style.color = "#ffffff";
      if (dateEl) dateEl.style.color = "rgba(255,255,255,0.9)";
    } else {
      if (fill) {
        fill.style.background = `color-mix(in srgb, ${color} 8%, var(--surface))`;
        fill.style.borderTop = `4px solid ${color}`;
      }
      if (label) label.style.color = color;
    }

    card.onclick = () => card.classList.toggle("active-flip");
    carousel.appendChild(card);
  });
}

function activityReportUrl(student, activity) {
  if (!activity) return "";

  const isSyntheticEac =
    activity.index === 999 || String(activity.codigo || "").trim().toLowerCase() === "eac";
  if (isSyntheticEac) return "";

  const rawAluno =
    (student && (student.token || student.nome || student.id || "")) || "";
  const rawActivity =
    activity.codigo ||
    activity.name ||
    (activity.index !== null && activity.index !== undefined
      ? `av. ${activity.index}`
      : "");

  const aluno = String(rawAluno).trim();
  const atividade = String(rawActivity).trim();
  if (!aluno || !atividade) return "";

  return `relatorio.html?aluno=${encodeURIComponent(aluno)}&atividade=${encodeURIComponent(atividade)}`;
}

function activityReportButtonMarkup(
  student,
  activity,
  className = "cc-preview-btn",
  label = "acessar relatório",
) {
  const url = activityReportUrl(student, activity);
  if (!url) return "";

  return `
    <a href="${url}" class="${className}">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 12h6M12 9v6M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/></svg>
      ${label}
    </a>
  `;
}

function lessonReportUrl(lesson) {
  if (!lesson || !lesson.codigo) return "";
  const aluno = currentStudent && (currentStudent.token || currentStudent.nome || "");
  if (!aluno) return "";
  return `relatorio.html?aluno=${encodeURIComponent(aluno)}&aula=${encodeURIComponent(lesson.codigo)}`;
}

function scrollLessonCarousel(dir) {
  const carousel = document.getElementById("lesson-carousel");
  if (!carousel) return;
  const card = carousel.querySelector(".lesson-card");
  if (!card) return;
  const cardWidth = card.offsetWidth + 20; // width + gap
  carousel.scrollBy({ left: dir * cardWidth, behavior: "smooth" });
}

function renderCarousel(student, activities) {
  const carousel = document.getElementById("activity-carousel");
  if (!carousel) return;
  carousel.innerHTML = "";

  // Create a copy and append EAC if available
  const filtered = [...activities];
  if (student.eac !== null && student.eac !== undefined) {
    filtered.push({
      index: 999,
      grade: student.eac,
      peso: 5,
      name: "estudos de aprendizagem contínua",
      codigo: "eac",
      anexo: null,
    });
  }

  if (!filtered || !filtered.length) {
    const section = document.getElementById("carousel-section");
    if (section) section.style.display = "none";
    return;
  }
  const section = document.getElementById("carousel-section");
  if (section) section.style.display = "block";

  filtered.forEach((av) => {
    const card = document.createElement("div");
    card.className = "carousel-card reveal";

    const g = av.grade;
    const gStr = g !== null ? g.toFixed(2) : "—";
    const maxForAv = av.peso !== null && av.peso !== undefined ? av.peso : 10;
    const pct = g !== null && maxForAv > 0 ? g / maxForAv : null;
    const pctPx = pct !== null ? Math.min(Math.round(pct * 100), 100) : 0;

    // Gradient fill: from 10% to 100% of the pastel color
    const fillColor = pastelFillGradient(pct);

    const codeLabel =
      av.index === 999 ? "eac" : av.codigo ? av.codigo : `av. ${av.index}`;
    const nameLabel = av.name ? av.name : "sem nome";
    const reportButtonMarkup = activityReportButtonMarkup(student, av);

    const qualAnalysis =
      pct >= 0.8
        ? "avançado"
        : pct >= 0.6
          ? "adequado"
          : pct >= 0.4
            ? "básico"
            : "abaixo do básico";

    card.innerHTML = `
                     <div class="cc-inner">
                         <div class="cc-front">
                             <div class="cc-fill" style="height: ${pctPx}%; background: ${fillColor};"></div>
                             <div class="cc-content">
                                 <span class="cc-label">${codeLabel}</span>
                                 <h3 class="cc-name" title="${nameLabel}">${nameLabel}</h3>
                                 <div class="cc-value">${gStr}</div>
                                 <span class="cc-weight-pct">${pct !== null ? pctPx + "%" : "—"}</span>
                             </div>
                         </div>
                         <div class="cc-back">
                             <span class="cc-label" style="position:absolute; top:20px;">${codeLabel}</span>
                             <div class="cc-back-details" style="position: fixed; top: 20%; text-align: left; width: 85%; z-index: 2;">
                                 <p style="font-size: 16px; font-weight: 800; color: var(--text); margin-bottom: 5px; text-transform: uppercase;">${qualAnalysis}</p>
                                 <p style="font-size: 12px; color: var(--text); margin-bottom: 20px; line-height: 1.4;">
                                     nesta atividade, você alcançou <strong>${gStr}</strong> de <strong>${maxForAv.toFixed(1)}</strong> pontos possíveis.
                                 </p>

                                 <div style="text-align: center; margin-top: 8px;">
                                     ${reportButtonMarkup}
                                 </div>
                             </div>
                             <p style="font-size: 9px; color: var(--text-muted); position:absolute; bottom:20px; letter-spacing: var(--tracking-wide); text-transform: uppercase;">clique para voltar</p>
                         </div>
                     </div>
                 `;

    card.addEventListener("click", (e) => {
      // Don't flip if clicking the button itself
      if (e.target.closest(".cc-preview-btn")) return;
      card.classList.toggle("active-flip");
    });

    carousel.appendChild(card);
  });
}

function scrollCarousel(dir) {
  const carousel = document.getElementById("activity-carousel");
  if (!carousel) return;
  const card = carousel.querySelector(".carousel-card");
  if (!card) return;
  const cardWidth = card.offsetWidth + 20; // width + gap
  carousel.scrollBy({ left: dir * cardWidth, behavior: "smooth" });
}

function renderNotasGrid(student, activities) {
  const grid = document.getElementById("notas-grid");
  if (!grid) return;
  grid.innerHTML = "";

  // Compute total max possible (sum of pesos, or count * 10 if no peso)
  const totalPeso = activities.reduce(
    (s, av) => s + (av.peso !== null && av.peso !== undefined ? av.peso : 10),
    0,
  );

  activities.forEach((av, i) => {
    const wrapper = document.createElement("div");
    wrapper.className = "nota-card-wrapper";
    wrapper.id = `nc-wrap-av${av.index}`;

    const card = document.createElement("div");
    card.className = "nota-card";

    const g = av.grade;
    const gStr = g !== null ? g.toFixed(2) : "—";
    const maxForAv = av.peso !== null && av.peso !== undefined ? av.peso : 10;
    const pct = g !== null && maxForAv > 0 ? g / maxForAv : null;
    const cls = pct !== null ? perfClass(pct) : "";
    const fillColor = pct !== null ? perfFillColor(pct) : "#4e4f50";
    const pctPx = pct !== null ? Math.round(pct * 100) : 0;

    // Always show código and nome with safe fallbacks.
    const codeLabel =
      av.index === 999 ? "eac" : av.codigo ? av.codigo : `av. ${av.index}`;
    const nameLabel = av.name ? av.name : "sem nome";

    card.innerHTML = `
         <span class="nc-label">${codeLabel}</span>
         <span class="nc-name" title="${nameLabel}">${nameLabel}</span>
         <span class="nc-value ${cls}">${gStr}</span>
         <div class="nc-weight-wrap">
             <div class="nc-weight-bar"><div class="nc-weight-fill" style="width:${pctPx}%;background:${fillColor}"></div></div>
             <span class="nc-weight-pct" style="color:${fillColor}; font-weight:700;">${pct !== null ? pctPx + "%" : "—"}</span>
         </div>
     `;
    wrapper.appendChild(card);
    grid.appendChild(wrapper);

    // Add "+" sign between activities
    if (i < activities.length - 1) {
      const plus = document.createElement("div");
      plus.className = "math-op";
      plus.textContent = "+";
      grid.appendChild(plus);
    }
  });

  // Add "=" sign before final card
  if (activities.length > 0) {
    const equals = document.createElement("div");
    equals.className = "math-op";
    equals.textContent = "=";
    grid.appendChild(equals);
  }

  // Final grade card
  const finalWrapper = document.createElement("div");
  finalWrapper.className = "nota-card-wrapper";

  const finalCard = document.createElement("div");
  finalCard.className = "nota-card final";
  const nf = student.notaFinal;
  const nfStr = nf !== null ? nf.toFixed(2) : "—";
  // For final card, compare against 10 (max nota final is typically 10)
  const nfPct = nf !== null ? nf / 10 : null;
  const nfCls = nfPct !== null ? perfClass(nfPct) : "";
  const nfFillColor = nfPct !== null ? perfFillColor(nfPct) : "#4e4f50";
  const nfPctPx = nfPct !== null ? Math.round(nfPct * 100) : 0;
  finalCard.innerHTML = `
     <span class="nc-label" data-tip="nota final consolidada do período (0 a 10).">nota final</span>
     <span class="nc-name"></span>
     <span class="nc-value ${nfCls}">${nfStr}</span>
     <div class="nc-weight-wrap">
         <div class="nc-weight-bar"><div class="nc-weight-fill" style="width:${nfPctPx}%;background:${nfFillColor}"></div></div>
         <span class="nc-weight-pct" style="color:${nfFillColor}; font-weight:700;">${nfPct !== null ? nfPctPx + "%" : "—"}</span>
     </div>
 `;
  finalWrapper.appendChild(finalCard);
  const finalAnexoSlot = document.createElement("div");
  finalAnexoSlot.className = "anexo-slot empty";
  const finalPlaceholder = document.createElement("span");
  finalPlaceholder.className = "anexo-btn";
  finalAnexoSlot.appendChild(finalPlaceholder);
  finalWrapper.appendChild(finalAnexoSlot);
  grid.appendChild(finalWrapper);

  // Render EAC Comparison
  const compWrapper = document.getElementById("eac-comparison-wrapper");
  const compContainer = document.getElementById("eac-comparison-container");
  if (student.eac !== null) {
    const avsForComp = activities.filter((a) => [2, 3, 4].includes(a.index));
    let sumGrades = 0;
    let sumPesos = 5; // Fixed base 5 as requested
    avsForComp.forEach((a) => {
      sumGrades += a.grade !== null ? a.grade : 0;
    });

    const eacGrade = student.eac;
    const eacMax = 5;

    const eacPct = eacMax > 0 ? eacGrade / eacMax : 0;
    const sumPct = sumPesos > 0 ? sumGrades / sumPesos : 0;

    const eacColor = perfFillColor(eacPct);
    const sumColor = perfFillColor(sumPct);

    let arrowHtml = "";
    // Compare raw grades so arrow points to the lower raw value
    if (eacGrade < sumGrades)
      arrowHtml = `<div style="font-size: 24px; color: var(--muted); font-weight: bold;">&gt;</div>`;
    else if (eacGrade > sumGrades)
      arrowHtml = `<div style="font-size: 24px; color: var(--muted); font-weight: bold;">&lt;</div>`;
    else
      arrowHtml = `<div style="font-size: 24px; color: var(--muted); font-weight: bold;">=</div>`;

    // Numbers get their color synced with their performance score via inline style
    compContainer.innerHTML = `
                 <div class="comp-card" id="comp-card-sum">
                     <span class="nc-label" data-tip="soma das avaliações 2, 3 e 4.">avs. 2 + 3 + 4</span>
                     <span class="nc-value ${perfClass(sumPct)}" style="color: ${sumColor};">${sumGrades.toFixed(2)}</span>
                     <div class="nc-weight-wrap">
                         <div class="nc-weight-bar"><div class="nc-weight-fill" style="width:${Math.round(sumPct * 100)}%;background:${sumColor}"></div></div>
                         <span class="nc-weight-pct" style="color:${sumColor}; font-weight:700;">${Math.round(sumPct * 100)}%</span>
                     </div>
                 </div>
                 ${arrowHtml}
                 <div class="comp-card" id="comp-card-eac">
                     <span class="nc-label" data-tip="estudos de aprendizagem contínua.">eac</span>
                     <span class="nc-value ${perfClass(eacPct)}" style="color: ${eacColor};">${eacGrade.toFixed(2)}</span>
                     <div class="nc-weight-wrap">
                         <div class="nc-weight-bar"><div class="nc-weight-fill" style="width:${Math.round(eacPct * 100)}%;background:${eacColor}"></div></div>
                         <span class="nc-weight-pct" style="color:${eacColor}; font-weight:700;">${Math.round(eacPct * 100)}%</span>
                     </div>
                 </div>
             `;
    compWrapper.style.display = "flex";

    // Apply accent border only to the card with the larger numeric value
    (function applyWinnerBorder() {
      const sumCardEl = document.getElementById("comp-card-sum");
      const eacCardEl = document.getElementById("comp-card-eac");
      if (!sumCardEl || !eacCardEl) return;
      const accent =
        getComputedStyle(document.documentElement)
          .getPropertyValue("--accent")
          .trim() || "";
      // Clear both first
      sumCardEl.style.borderColor = "";
      eacCardEl.style.borderColor = "";
      if (sumGrades > eacGrade) {
        sumCardEl.style.borderColor = accent;
      } else if (eacGrade > sumGrades) {
        eacCardEl.style.borderColor = accent;
      }
    })();

    // Draw connections and equalize widths immediately after render
    setTimeout(() => {
      syncCompCardWidths();
      drawConnections();
    }, 10);
  } else {
    compWrapper.style.display = "none";
    compContainer.innerHTML = "";
    const svg = document.getElementById("eac-lines-svg");
    if (svg) svg.innerHTML = "";
  }
}

function syncCompCardWidths() {
  const firstAvCard = document.querySelector(".nota-card-wrapper .nota-card");
  const sumCard = document.getElementById("comp-card-sum");
  const eacCard = document.getElementById("comp-card-eac");
  if (firstAvCard && sumCard && eacCard) {
    const w = firstAvCard.offsetWidth;
    sumCard.style.width = w + "px";
    eacCard.style.width = w + "px";
  }
}

function drawConnections() {
  const svg = document.getElementById("eac-lines-svg");
  if (!svg) return;
  svg.innerHTML = "";

  const sumCard = document.getElementById("comp-card-sum");
  if (!sumCard) return;

  const contentEl = document.getElementById("content");
  const contentRect = contentEl.getBoundingClientRect();
  const sumRect = sumCard.getBoundingClientRect();

  // Destination is the top middle of the sum card
  const destX = sumRect.left + sumRect.width / 2 - contentRect.left;
  const destY = sumRect.top - contentRect.top;

  const connectors = [2, 3, 4]
    .map((idx) => {
      const wrap = document.getElementById(`nc-wrap-av${idx}`);
      if (!wrap) return null;
      const card = wrap.querySelector(".nota-card");
      if (!card) return null;
      return {
        wrapRect: wrap.getBoundingClientRect(),
        cardRect: card.getBoundingClientRect(),
      };
    })
    .filter(Boolean);

  if (!connectors.length) return;

  const cardBottoms = connectors.map(
    (c) => c.cardRect.bottom - contentRect.top,
  );
  // 30px (30px) vertical height drop from the activity cards
  const laneY = Math.max(...cardBottoms) + 30;

  connectors.forEach((c) => {
    // Start from the bottom center of each own note box (nota-card).
    const startX = c.cardRect.left + c.cardRect.width / 2 - contentRect.left;
    const startY = c.cardRect.bottom - contentRect.top;

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");

    // Generate path d string
    const d = `M ${startX} ${startY} L ${startX} ${laneY} L ${destX} ${laneY} L ${destX} ${destY}`;
    path.setAttribute("d", d);
    path.setAttribute("fill", "none");

    // Match exactly the CSS border thickness via computed style from a card
    path.style.stroke = "var(--border)";
    path.style.strokeWidth = "1px";
    path.setAttribute("stroke-linejoin", "round");

    svg.appendChild(path);
  });
}

window.addEventListener("resize", () => {
  const contentCheck = document.getElementById("content");
  if (
    currentStudent &&
    contentCheck &&
    contentCheck.classList.contains("visible")
  ) {
    syncCompCardWidths();
    drawConnections();
  }
  resizeGraphToCalendar();
});

function renderCascata(student, activities) {
  if (chartCascata) {
    chartCascata.destroy();
    chartCascata = null;
  }

  const cascataCanvas = document.getElementById("chart-cascata");
  if (!cascataCanvas) return;
  const ctx = cascataCanvas.getContext("2d");

  function wrapLabel(text, maxLineLen = 16) {
    const raw = (text || "").trim();
    if (!raw) return ["—"];
    const words = raw.split(/\s+/);
    const lines = [];
    let line = "";
    for (const w of words) {
      const candidate = line ? `${line} ${w}` : w;
      if (candidate.length <= maxLineLen) {
        line = candidate;
      } else {
        if (line) lines.push(line);
        line = w;
      }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [raw];
  }

  // Filtrar atividades para excluir o EAC
  const filteredActivities = activities.filter((av) => av.index !== 999);

  // Labels for individual assessments: use avaliação name and wrap long labels.
  const actLabelNames = filteredActivities.map(
    (av) => av.name || av.codigo || `av. ${av.index}`,
  );
  const actLabels = actLabelNames.map((name) => wrapLabel(name));
  const values = filteredActivities.map((av) =>
    av.grade !== null ? av.grade : 0,
  );

  // Compute running base for waterfall
  const bases = [];
  let runningTotal = 0;
  values.forEach((v) => {
    bases.push(runningTotal);
    runningTotal += v;
  });

  const nf = student.notaFinal !== null ? student.notaFinal : 0;

  // Floating bars for individual activities
  const floatingData = values.map((v, i) => [bases[i], bases[i] + v]);

  // Color each bar by performance relative to its peso
  const actColors = filteredActivities.map((av, i) => {
    const g = av.grade !== null ? av.grade : 0;
    const maxForAv = av.peso !== null && av.peso !== undefined ? av.peso : 10;
    const pct = maxForAv > 0 ? g / maxForAv : 0;
    const c = pastelFillColor(pct);
    // Get computed CSS variable value
    const style = getComputedStyle(document.documentElement);
    const hexColor = style.getPropertyValue(c.replace('var(', '').replace(')', '')).trim();
    // convert hex to rgba
    const r = parseInt(hexColor.slice(1, 3), 16),
      gr = parseInt(hexColor.slice(3, 5), 16),
      b = parseInt(hexColor.slice(5, 7), 16);
    return `rgba(${r},${gr},${b},1)`;
  });

  // Total bar: a single bar from 0 to runningTotal (sum of all grades)
  // placed as a separate dataset on a virtual label "total"
  const totalLabel = ["total"];
  const allLabels = [...actLabels, totalLabel];

  // For the activity dataset: null for the total column
  const floatingWithNull = [...floatingData, null];
  const actColorsWithNull = [...actColors, "transparent"];

  // For the total dataset: null for all activity columns, then [0, runningTotal]
  const totalPct = nf / 10;
  const totalColor = pastelFillColor(totalPct);
  const totalColorRgba = (() => {
    const style = getComputedStyle(document.documentElement);
    const hexColor = style.getPropertyValue(totalColor.replace('var(', '').replace(')', '')).trim();
    const r2 = parseInt(hexColor.slice(1, 3), 16),
      g2 = parseInt(hexColor.slice(3, 5), 16),
      b2 = parseInt(hexColor.slice(5, 7), 16);
    return `rgba(${r2},${g2},${b2},1)`;
  })();
  const totalDataset = [...filteredActivities.map(() => null), [0, nf]];

  chartCascata = new Chart(ctx, {
    type: "bar",
    data: {
      labels: allLabels,
      datasets: [
        {
          label: "notas",
          data: floatingWithNull,
          backgroundColor: actColorsWithNull,
          borderWidth: 0,
          borderRadius: 6,
          borderSkipped: 'bottom',
        },
        {
          label: `total: ${nf.toFixed(2)}`,
          data: totalDataset,
          backgroundColor: totalColorRgba,
          borderColor: totalColorRgba,
          borderWidth: 0,
          borderRadius: 6,
          borderSkipped: 'bottom',
        },
      ],
    },
    plugins: [{
      id: 'gradientFill',
      beforeDatasetsDraw(chart) {
        const { ctx, chartArea } = chart;
        if (!chartArea) return;
        chart.data.datasets.forEach((_, di) => {
          const meta = chart.getDatasetMeta(di);
          meta.data.forEach((bar, i) => {
            const colorStr = di === 0 ? actColorsWithNull[i] : totalColorRgba;
            if (!colorStr || colorStr === "transparent") return;
            const m = colorStr.match(/rgba?\(([^)]+)\)/);
            if (!m) return;
            const [r, g, b] = m[1].split(',').map(v => parseInt(v));
            const barBottom = bar.base;
            const barTop = bar.y;
            const grad = ctx.createLinearGradient(0, barBottom, 0, barTop);
            grad.addColorStop(0, `rgba(${r},${g},${b},0.2)`);
            grad.addColorStop(1, `rgba(${r},${g},${b},1)`);
            bar.options.backgroundColor = grad;
          });
        });
      }
    }],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              if (ctx.datasetIndex === 0) {
                const d = ctx.raw;
                if (!d) return null;
                const [base, top] = Array.isArray(d) ? d : [0, d];
                return ` ${actLabelNames[ctx.dataIndex] || "atividade"}: ${(top - base).toFixed(2)}`;
              }
              if (ctx.datasetIndex === 1) {
                return ` total acumulado: ${nf.toFixed(2)}`;
              }
              return ` nota final: ${nf.toFixed(2)}`;
            },
          },
        },
      },
      scales: (() => {
        const mutedColor = getComputedStyle(document.documentElement).getPropertyValue('--text-muted').trim();
        return {
          y: {
            stacked: true,
            beginAtZero: true,
            max: 10,
            ticks: {
              color: "#777",
              font: { family: '"Outfit", sans-serif', size: 11 },
              stepSize: 2,
            },
            grid: { color: mutedColor },
          },
          x: {
            stacked: true,
            ticks: {
              color: "#777",
              font: { family: '"Outfit", sans-serif', size: 11 },
              autoSkip: false,
              maxRotation: 0,
              minRotation: 0,
            },
            grid: { color: mutedColor },
          },
        };
      })(),
    },
  });
}

function normalizeDominioLabel(raw) {
  const txt = fix(raw || "");
  const n = txt
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (!n) return "não informado";
  if (n.includes("abaixo")) return "abaixo do básico";
  if (n.includes("avanc")) return "avançado";
  if (n.includes("adequ")) return "adequado";
  if (n.includes("basic")) return "básico";
  return txt;
}

function dominioLevelClass(label) {
  const n = (label || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (n.includes("abaixo")) return "level-below";
  if (n.includes("basic")) return "level-basic";
  if (n.includes("adequ")) return "level-adequado";
  if (n.includes("avanc")) return "level-avancado";
  return "level-unknown";
}

function renderResumo(student) {
  const el = document.getElementById("summary-text");
  if (!el) return;
  const resumo = (student.resumo || "")
    .trim()
    .replace(/["“”]\s*$/, "")
    .trim();
  if (!resumo) {
    el.textContent = "sem resumo disponível para este aluno.";
    el.classList.add("is-empty");
    return;
  }
  el.textContent = resumo;
  el.classList.remove("is-empty");
}

const AUTOAV_OPTIONS = ["avançado", "adequado", "básico", "abaixo do básico"];
async function renderObjetivos(student) {
  const section = document.getElementById("exp-carousel-section");
  const carousel = document.getElementById("exp-carousel");
  const empty = document.getElementById("exp-empty");
  if (!section || !carousel) return;
  carousel.innerHTML = "";

  // ── Modo Supabase ─────────────────────────────────────────
  if (window.SUPABASE_CONFIG && student.disciplinaId) {
    section.style.display = "block";
    carousel.innerHTML = '<div style="color:var(--text-muted);font-size:1.2rem;padding:1rem 0">carregando expectativas...</div>';

    try {
      const [expectativas, desempenhos, dqRows, aulasRows] = await Promise.all([
        sbFetch(`expectativas?select=*&disciplina_id=eq.${student.disciplinaId}&order=id`),
        sbFetch(`desempenho_expectativas?select=expectativa_id,nota,nivel_dominio,autoavaliacao,comentario&aluno_id=eq.${student.id}&disciplina_id=eq.${student.disciplinaId}`),
        sbFetch(`desempenho_questoes?select=avaliacao_id,questoes(expectativa_id)&aluno_id=eq.${student.id}`),
        sbFetch(`aulas?select=codigo,expectativas&turma_id=eq.${student.turma}&expectativas=not.is.null`),
      ]);

      carousel.innerHTML = "";

      if (!expectativas.length) {
        section.style.display = "none";
        return;
      }
      if (empty) empty.style.display = "none";

      const deMap = {};
      desempenhos.forEach((d) => { deMap[d.expectativa_id] = d; });

      const testedMap = {};
      dqRows.forEach((r) => {
        const eid = r.questoes?.expectativa_id;
        if (!eid) return;
        if (!testedMap[eid]) testedMap[eid] = new Set();
        testedMap[eid].add(r.avaliacao_id);
      });

      const aulaMap = {};
      aulasRows.forEach((a) => {
        (a.expectativas || "").split(/[,;\s]+/).filter(Boolean).forEach((eid) => {
          if (!aulaMap[eid]) aulaMap[eid] = new Set();
          aulaMap[eid].add(a.codigo);
        });
      });

      expectativas.forEach((exp) => {
        const de = deMap[exp.id] || {};
        const nivelLabel = de.nivel_dominio || "—";
        const nivelPct = de.nota != null ? de.nota / 10 : null;
        const nivelPerf = nivelPct !== null ? perfClass(nivelPct) : "";
        const perfKey = nivelPerf.replace("perf-", "");
        const fillColor = nivelPct !== null ? pastelFillGradient(nivelPct) : "var(--surface)";
        const fillPct = nivelPct !== null ? Math.round(nivelPct * 100) : 0;
        const testedIn = testedMap[exp.id] ? [...testedMap[exp.id]].join(", ") : "—";
        const workedIn = aulaMap[exp.id] ? [...aulaMap[exp.id]].join(", ") : "—";
        const currentDominio = de.nivel_dominio ? normalizeDominioLabel(de.nivel_dominio) : "";
        const autoavAtual = de.autoavaliacao || "";
        const autoavOptions = ["", ...AUTOAV_OPTIONS].map((opt) => {
          const isSelected = opt && autoavAtual && normalizeDominioLabel(opt) === normalizeDominioLabel(autoavAtual);
          return `<option value="${opt}"${isSelected ? " selected" : ""}>${opt || "selecione"}</option>`;
        }).join("");

        const card = document.createElement("div");
        card.className = "exp-card reveal";
        card.innerHTML = `
          <div class="cc-inner">
            <div class="cc-front">
              <div class="cc-fill" style="height:${fillPct}%; background:${fillColor};"></div>
              <div class="cc-content" style="justify-content:space-between;">
                <span style="font-family:var(--font-mono);font-size:1.4rem;font-weight:700;color:var(--text);z-index:2;">${exp.id}</span>
                <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);text-align:center;z-index:2;pointer-events:none;">
                  <span class="obj-nivel-pill"${perfKey ? ` data-perf="${perfKey}"` : ""} style="font-size:2.4rem;">${nivelLabel}</span>
                </div>
                <div style="display:flex;flex-direction:column;gap:1rem;z-index:2;">
                  <p style="font-size:1.3rem;line-height:1.45;color:var(--text);opacity:0.85;margin:0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;">${exp.descricao || ""}</p>
                </div>
              </div>
            </div>
            <div class="cc-back">
              <div class="lc-back-title">${exp.id}</div>
              <div class="exp-back-scroll">
                <div class="lc-detail-item" style="margin-bottom: 1.2rem;">
                  <p style="font-size: 1.6rem; font-weight: 800; color: var(--text); margin-bottom: 0.4rem; text-transform: uppercase;">${nivelLabel}</p>
                  <p style="font-size: 1.2rem; color: var(--text); line-height: 1.4;">
                    nesta expectativa, seu nível de domínio atual é <strong>${nivelLabel}</strong> (nota <strong>${de.nota != null ? de.nota.toFixed(1) : "—"}</strong> de 10).
                  </p>
                </div>
                <div class="lc-detail-item" style="line-height:1.35;margin-bottom:0.4rem;"><strong>descrição:</strong> ${exp.descricao || ""}</div>
                <div class="lc-detail-item"><strong>testada em:</strong> ${testedIn}</div>
                <div class="lc-detail-item"><strong>trabalhada em:</strong> ${workedIn}</div>
                <div class="lc-detail-item" style="margin-top:0.6rem;display:flex;align-items:center;gap:0.8rem;flex-wrap:wrap;">
                  <strong>autoavaliação:</strong>
                  <select class="obj-autoav-select exp-autoav">${autoavOptions}</select>
                </div>
                <div class="lc-detail-item" style="margin-top:1.5rem; display:flex; flex-direction:column; gap:0.8rem; align-items:center; width:100%;">
                  <button type="button" class="obj-comment-btn exp-comment-btn">${de.comentario ? "editar comentário" : "adicionar comentário"}</button>
                  <a href="relatorio.html?aluno=${encodeURIComponent(student.token)}&expectativa=${encodeURIComponent(exp.id)}" class="cc-preview-btn" style="text-decoration:none;" target="_blank"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 12h6M12 9v6M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"/></svg> acessar relatório</a>
                </div>
              </div>
            </div>
          </div>
        `;

        const sel = card.querySelector(".exp-autoav");
        if (sel) {
          sel.addEventListener("click", (e) => e.stopPropagation());
          sel.addEventListener("change", (e) => {
            e.stopPropagation();
            upsertDesempenhoField(student.id, exp.id, student.disciplinaId, "autoavaliacao", sel.value || null);
          });
        }

        const comBtn = card.querySelector(".exp-comment-btn");
        if (comBtn) {
          comBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const input = prompt("comentário sobre esta habilidade:", de.comentario || "");
            if (input === null) return;
            de.comentario = input || null;
            comBtn.textContent = input ? "editar comentário" : "adicionar comentário";
            const comText = card.querySelector(".exp-comment-text");
            if (comText) comText.textContent = input || "";
            upsertDesempenhoField(student.id, exp.id, student.disciplinaId, "comentario", input || null);
          });
        }

        card.addEventListener("click", () => card.classList.toggle("active-flip"));
        carousel.appendChild(card);
      });

    } catch (err) {
      carousel.innerHTML = "";
      if (empty) { empty.textContent = "erro ao carregar expectativas."; empty.style.display = "block"; }
      console.error("renderObjetivos:", err);
    }
    return;
  }

  // ── Modo CSV: sem suporte a deck ──────────────────────────
  section.style.display = "none";
}

async function upsertDesempenhoField(alunoId, expectativaId, disciplinaId, field, value) {
  try {
    const payload = {
      aluno_id: alunoId,
      expectativa_id: expectativaId,
      disciplina_id: disciplinaId,
      trimestre: 1,
      ano_letivo: 2026,
    };
    payload[field] = value;
    await fetch(
      window.SUPABASE_CONFIG.url + "/rest/v1/desempenho_expectativas?on_conflict=aluno_id,expectativa_id,trimestre,ano_letivo",
      {
        method: "POST",
        headers: {
          apikey: window.SUPABASE_CONFIG.key,
          Authorization: "Bearer " + window.SUPABASE_CONFIG.key,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(payload),
      }
    );
  } catch (err) {
    console.error("erro ao salvar " + field + ":", err);
  }
}

function renderObs(student) {
  const obsEl = document.getElementById("obs-section");
  const obsText = document.getElementById("obs-text");
  if (!obsEl) return;
  if (student.observacoes) {
    if (obsText) obsText.textContent = student.observacoes;
    obsEl.style.display = "block";
  } else {
    obsEl.style.display = "none";
  }
}

/* ═══════════════════════════════════════════════════════════
            OCORRÊNCIAS
         ═══════════════════════════════════════════════════════════ */
function parseOccurrencesRows(rows) {
  if (!rows || !rows.length) return [];

  const r0 = rows[0];
  const cId = col(r0, ["id", "codigo", "matricula", "matrícula"]);
  const cAluno = col(r0, ["aluno", "nome"]);
  const cAlunoN8n = col(r0, ["aluno_n8n"]);
  const cData = colExact(r0, /^data$/i) || col(r0, ["data"]);
  const cCategoria = col(r0, ["categoria", "tipo"]);
  const cDesc = col(r0, [
    "ocorrência",
    "ocorrencia",
    "descrição",
    "descricao",
    "relato",
    "registro",
  ]);
  const cEfeito = col(r0, [
    "efeito",
    "consequencia",
    "consequência",
    "acao",
    "ação",
    "medida",
    "sancao",
    "sanção",
  ]);
  const cSituacao = col(r0, ["situação", "situacao", "status"]);
  const cCodigoOcorrencia = col(r0, ["código da ocorrência", "codigo da ocorrencia", "codigo_ocorrencia", "ocorrencia_codigo"]);
  const cTurma = col(r0, ["turma"]);

  if (!cData) return [];
  if (!cId && !cAluno && !cAlunoN8n) return [];

  const result = [];
  rows.forEach((row, idx) => {
    const dataRaw = fix(row[cData]);
    if (!dataRaw) return;

    const idRaw = cId ? fix(row[cId]) : "";
    const alunoRaw = cAluno ? fix(row[cAluno]) : "";
    const alunoN8nRaw = cAlunoN8n ? fix(row[cAlunoN8n]) : "";
    const categoriaRaw = fix(cCategoria ? row[cCategoria] : "");
    const descRaw = fix(cDesc ? row[cDesc] : "");
    const efeitoRaw = fix(cEfeito ? row[cEfeito] : "");
    const situacaoRaw = fix(cSituacao ? row[cSituacao] : "");
    const turmaRaw = cTurma ? fix(row[cTurma]) : "";
    const codigoOcorrencia = normalizeOccurrenceCode(cCodigoOcorrencia ? row[cCodigoOcorrencia] : "");

    const idTerms = parseMultiTermValue(idRaw);
    const nameTerms = parseMultiTermValue(alunoN8nRaw || alunoRaw);

    if (!idTerms.length && !nameTerms.length) return;

    if (!nameTerms.length) {
      idTerms.forEach((term, subIdx) => {
        if (!term || term.startsWith("#")) return;
        result.push({
          id: `occ-${idx}-${subIdx}`,
          idRaw: term,
          idKey: normalizeToken(term),
          idMatchKey: normalizeMatchKey(term),
          idDigits: normalizeDigitsKey(term),
          nomeRaw: "",
          nomeKey: "",
          nomeMatchKey: "",
          aluno: term,
          data: dataRaw,
          dataKey: dateKeyFromText(dataRaw),
          turma: turmaRaw,
          categoria: categoriaRaw,
          codigoOcorrencia,
          codigoOcorrenciaLabel: getOccurrenceCodeLabel(codigoOcorrencia),
          ocorrencia: descRaw,
          descricao: descRaw,
          efeito: efeitoRaw,
          situacao: situacaoRaw,
        });
      });
      return;
    }

    nameTerms.forEach((name, subIdx) => {
      const linkedId = idTerms[subIdx] || idTerms[0] || name;
      if (!linkedId || linkedId.startsWith("#")) return;
      result.push({
        id: `occ-${idx}-${subIdx}`,
        idRaw: linkedId,
        idKey: normalizeToken(linkedId),
        idMatchKey: normalizeMatchKey(linkedId),
        idDigits: normalizeDigitsKey(linkedId),
        nomeRaw: name,
        nomeKey: normalizeToken(name),
        nomeMatchKey: normalizeMatchKey(name),
        aluno: name || linkedId,
        data: dataRaw,
        dataKey: dateKeyFromText(dataRaw),
        turma: turmaRaw,
        categoria: categoriaRaw,
        codigoOcorrencia,
        codigoOcorrenciaLabel: getOccurrenceCodeLabel(codigoOcorrencia),
        ocorrencia: descRaw,
        descricao: descRaw,
        efeito: efeitoRaw,
        situacao: situacaoRaw,
      });
    });
  });
  return result;
}

function getOccurrencesForStudent(student) {
  if (!student) return [];

  const idRaw = fix(student.id || "");
  const nomeRaw = fix(student.nome || "");
  const tokenRaw = fix(student.token || "");

  const idKey = normalizeToken(idRaw);
  const nomeKey = normalizeToken(nomeRaw);
  const tokenKey = normalizeToken(tokenRaw);

  const idMatchKey = normalizeMatchKey(idRaw);
  const nomeMatchKey = normalizeMatchKey(nomeRaw);

  const idDigits = normalizeDigitsKey(idRaw);
  const tokenDigits = normalizeDigitsKey(tokenRaw);

  if (!idKey && !nomeKey && !tokenKey) return [];

  return allOccurrences.filter((o) => {
    const idKeyList = Array.isArray(o.idKeyList)
      ? o.idKeyList
      : [o.idKey].filter(Boolean);
    const idMatchKeyList = Array.isArray(o.idMatchKeyList)
      ? o.idMatchKeyList
      : [o.idMatchKey].filter(Boolean);
    const idDigitsList = Array.isArray(o.idDigitsList)
      ? o.idDigitsList
      : [o.idDigits].filter(Boolean);

    if (idDigits && idDigitsList.includes(idDigits)) return true;
    if (tokenDigits && idDigitsList.includes(tokenDigits)) return true;
    if (idKey && idKeyList.includes(idKey)) return true;
    if (tokenKey && idKeyList.includes(tokenKey)) return true;
    if (idMatchKey && idMatchKeyList.includes(idMatchKey)) return true;
    if (nomeMatchKey && idMatchKeyList.includes(nomeMatchKey)) return true;
    if (nomeMatchKey && o.nomeMatchKey && o.nomeMatchKey === nomeMatchKey) return true;
    if (nomeKey && o.nomeKey && o.nomeKey === nomeKey) return true;
    if (idMatchKey && o.nomeMatchKey && o.nomeMatchKey === idMatchKey) return true;
    if (tokenKey && o.nomeKey && o.nomeKey === tokenKey) return true;
    return false;
  });
}

function buildOccurrencesIndex(student) {
  currentStudentOccurrences = getOccurrencesForStudent(student);
  occurrencesByKey = new Map();
  if (!student || !student.turma) return;
  const turmaKey = normalizeTurma(student.turma || "");
  if (!turmaKey) return;
  currentStudentOccurrences.forEach((occ) => {
    if (!occ.dataKey) return;
    const key = `${occ.dataKey}|${turmaKey}`;
    const list = occurrencesByKey.get(key) || [];
    list.push(occ);
    occurrencesByKey.set(key, list);
  });
}

function occurrenceSortValue(occ, key) {
  if (!occ) return "";
  if (key === "data" || key === "dataHora") {
    const v = dateTimeValue(occ.data);
    return v !== null ? v : occ.data || "";
  }
  if (key === "aluno" || key === "nome") return occ.aluno || occ.nomeRaw || "";
  if (key === "tipo" || key === "categoria") return occ.categoria || "";
  if (key === "codigoOcorrencia") return occ.codigoOcorrenciaLabel || occ.codigoOcorrencia || "";
  if (key === "ocorrencia" || key === "descricao") return occ.ocorrencia || occ.descricao || "";
  if (key === "efeito") return occ.efeito || "";
  if (key === "situacao") return occ.situacao || "";
  return "";
}

function sortOccurrences(list) {
  const { key, dir } = occurrenceSort;
  const factor = dir === "asc" ? 1 : -1;
  return [...list].sort((a, b) => {
    const av = occurrenceSortValue(a, key);
    const bv = occurrenceSortValue(b, key);
    if (av === "" || av === null || av === undefined) return 1;
    if (bv === "" || bv === null || bv === undefined) return -1;
    if (typeof av === "number" && typeof bv === "number")
      return (av - bv) * factor;
    return (
      String(av).localeCompare(String(bv), "pt-BR", {
        numeric: true,
        sensitivity: "base",
      }) * factor
    );
  });
}

function updateOccurrenceSortIndicators() {
  document.querySelectorAll(".occ-sort").forEach((btn) => {
    const key = btn.dataset.key;
    const icon = btn.querySelector(".occ-sort-icon");
    if (!icon) return;
    if (key === occurrenceSort.key) {
      icon.textContent = occurrenceSort.dir === "asc" ? "↑" : "↓";
    } else {
      icon.textContent = "↕";
    }
  });
}

function renderOccurrencesTable(student) {
  const section = document.getElementById("occurrences-section");
  const empty = document.getElementById("occurrences-empty");
  const wrap = document.getElementById("occurrences-table-wrap");
  const body = document.getElementById("occurrences-tbody");
  if (!section || !empty || !wrap || !body) return;

  if (!student) {
    section.style.display = "none";
    currentStudentOccurrences = [];
    occurrencesByKey = new Map();
    body.innerHTML = "";
    return;
  }

  section.style.display = "block";
  buildOccurrencesIndex(student);

  if (!currentStudentOccurrences.length) {
    if (!allOccurrences.length) {
      empty.textContent =
        "aba de ocorrências não encontrada ou não carregada na planilha.";
      empty.title =
        'Verifique se a planilha possui uma aba chamada "ocorrências | 2026" ou "ocorrencias | 2026".';
    } else {
      empty.textContent = "sem ocorrências para este aluno.";
      empty.title = "";
    }
    empty.style.display = "block";
    wrap.style.display = "none";
    body.innerHTML = "";
    return;
  }

  empty.style.display = "none";
  wrap.style.display = "block";

  updateOccurrenceSortIndicators();
  const sorted = sortOccurrences(currentStudentOccurrences);
  body.innerHTML = "";

  sorted.forEach((occ) => {
    const tr = document.createElement("tr");
    tr.className = "occurrence-row";

    const cells = [
      { value: occ.aluno || occ.nomeRaw || "—" },
      { value: occ.categoria || "—" },
      { value: occ.codigoOcorrenciaLabel || occ.codigoOcorrencia || "—", className: "occ-code-cell" },
      { value: occ.ocorrencia || occ.descricao || "—", className: "occ-desc" },
      { value: occ.situacao || "—" },
      { value: occ.data || "—" },
    ];

    cells.forEach((cell) => {
      const td = document.createElement("td");
      td.textContent = cell.value;
      if (cell.className) td.className = cell.className;
      tr.appendChild(td);
    });

    tr.style.cursor = "pointer";
    tr.addEventListener("click", () => openOccurrenceModal(occ));
    body.appendChild(tr);
  });
}


// ── OCCURRENCE MODAL & FILTER ────────────────────────────
let occurrenceFilter = null;

function clearOccurrenceFilter(silent) {
  occurrenceFilter = null;
  const btn = document.getElementById("occ-clear-filter");
  if (btn) btn.style.display = "none";
  if (!silent && currentStudent) renderOccurrencesTable(currentStudent);
}

function openOccurrenceModal(occ) {
  if (!occ) return;
  const modal = document.getElementById("occurrence-modal");
  if (!modal) return;

  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val || "—";
  };

  set("occ-modal-title", occ.ocorrencia || occ.descricao || "ocorrência");
  set("occ-modal-sub", occ.categoria || "");
  set("occ-modal-aluno", occ.aluno || occ.nomeRaw || currentStudent?.nome || "");
  set("occ-modal-tipo", occ.categoria || "");
  set("occ-modal-situacao", occ.situacao || "");
  set("occ-modal-codigo", occ.codigoOcorrenciaLabel || occ.codigoOcorrencia || "");
  set("occ-modal-datahora", occ.data || "");
  set("occ-modal-descricao", occ.ocorrencia || occ.descricao || "");

  const lessonEl = document.getElementById("occ-modal-lesson");
  if (lessonEl) lessonEl.textContent = occ.efeito || "—";

  modal.classList.add("visible");
}


function closeOccurrenceModal() {
  const modal = document.getElementById("occurrence-modal");
  if (modal) modal.classList.remove("visible");
}

function getOccurrencesForLesson(lesson) {
  if (!lesson) return [];
  const dateKey = dateKeyFromText(lesson.data || "");
  const turmaKey = normalizeTurma(lesson.turma || "");
  if (!dateKey || !turmaKey) return [];
  const key = `${dateKey}|${turmaKey}`;
  return occurrencesByKey.get(key) || [];
}

/* ═══════════════════════════════════════════════════════════
            CALENDAR
         ═══════════════════════════════════════════════════════════ */
let currentDate = new Date();
let calendarEvents = [];
let selectedDayEl = null; // currently highlighted day element
let lpCurrentLessons = []; // lessons shown in panel
let lpCurrentIndex = 0; // which lesson in nav

// Colors per discipline (same palette as the graph)
const DISC_COLORS = {
  geografia: "var(--blue)",
  sociologia: "var(--pink)",
};
function discColor(disc) {
  const key = (disc || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  return DISC_COLORS[key] || "var(--text-muted)";
}

function parseLessonsRows(rows) {
  if (!rows || !rows.length) return [];

  const r0 = rows[0];
  const cData = col(r0, ["data"]);
  const cTurma = col(r0, ["turma"]);
  if (!cData || !cTurma) return [];

  const cEscola = col(r0, ["escola"]);
  const cDisc = col(r0, ["disiciplina", "disciplina", "materia", "matéria"]);
  const cTurno = col(r0, ["turno"]);
  const cAno = col(r0, ["ano"]);
  const cPeriodo = col(r0, ["períodos", "periodos"]);
  const cCodigo = col(r0, ["código", "codigo", "cod"]);
  const cHab = col(r0, ["habilidades"]);
  const cHab1 = col(r0, ["habilidade 1"]);
  const cHab2 = col(r0, ["habilidade 2"]);
  const cHab3 = col(r0, ["habilidade 3"]);
  const cHab4 = col(r0, ["habilidade 4"]);
  const cObj = col(r0, ["objetos do conhecimento", "objeto"]);
  const cAvaliacao = col(r0, ["avaliação", "avaliacao"]);
  const cParecer = col(r0, ["parecer"]);
  const cCodigoOcorrencia = col(r0, ["código da ocorrência", "codigo da ocorrencia", "codigo_ocorrencia", "ocorrencia_codigo"]);
  const cDesc = col(r0, ["descrição", "descricao"]);
  const cAnexo = col(r0, ["link", "anexo", "material"]);

  return rows
    .filter((row) => {
      return fix(row[cData]) && fix(row[cTurma]);
    })
    .map((row) => {
      const habs = [row[cHab1], row[cHab2], row[cHab3], row[cHab4], row[cHab]]
        .map((v) => fix(v))
        .filter(Boolean);
      const codigoOcorrencia = normalizeOccurrenceCode(cCodigoOcorrencia ? row[cCodigoOcorrencia] : "");
      return {
        data: fix(row[cData]),
        escola: fix(cEscola ? row[cEscola] : ""),
        disciplina: fix(cDisc ? row[cDisc] : ""),
        turno: fix(cTurno ? row[cTurno] : ""),
        ano: fix(cAno ? row[cAno] : ""),
        turma: fix(row[cTurma]),
        periodos: fix(cPeriodo ? row[cPeriodo] : ""),
        codigo: fix(cCodigo ? row[cCodigo] : ""),
        codigoOcorrencia,
        codigoOcorrenciaLabel: getOccurrenceCodeLabel(codigoOcorrencia),
        habilidades: habs.join(" · "),
        objetos: fix(cObj ? row[cObj] : ""),
        avaliacao: fix(cAvaliacao ? row[cAvaliacao] : ""),
        parecer: fix(cParecer ? row[cParecer] : ""),
        descricao: fix(cDesc ? row[cDesc] : ""),
        anexo: fix(cAnexo ? row[cAnexo] : ""),
      };
    });
}


// Carregar aulas do arquivo CSV (aba aulas | 2026)
async function loadLessons(rawUrl) {
  allLessons = [];
  try {
    const normalized = normalizeCsvUrl(rawUrl);
    if (!normalized || !isValidHttpUrl(normalized)) return;

    const parsedUrl = new URL(normalized);

    const lessonsUrl = new URL(parsedUrl.toString());
    lessonsUrl.searchParams.set("gid", LESSONS_GID);
    lessonsUrl.searchParams.delete("sheet");
    lessonsUrl.searchParams.set("single", "true");
    lessonsUrl.searchParams.set("output", "csv");

    const fallbackUrl = new URL(parsedUrl.toString());
    fallbackUrl.searchParams.delete("sheet");
    fallbackUrl.searchParams.set("output", "csv");

    const candidates = [
      { label: `gid ${LESSONS_GID}`, url: lessonsUrl.toString() },
    ];

    const pubMatch = parsedUrl.pathname.match(
      /\/spreadsheets\/d\/e\/([a-zA-Z0-9-_]+)/,
    );
    if (pubMatch) {
      const pubBase = `https://docs.google.com/spreadsheets/d/e/${pubMatch[1]}/pub`;
      candidates.push(
        {
          label: "pub csv (gid)",
          url: `${pubBase}?gid=${LESSONS_GID}&single=true&output=csv`,
        },
        {
          label: "pub csv (alt)",
          url: `${pubBase}?output=csv&gid=${LESSONS_GID}&single=true`,
        },
        {
          label: "pub gviz",
          url: `https://docs.google.com/spreadsheets/d/e/${pubMatch[1]}/gviz/tq?tqx=out:csv&gid=${LESSONS_GID}`,
        },
      );
    }

    const docMatch = pubMatch
      ? null
      : parsedUrl.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (docMatch) {
      candidates.push(
        {
          label: "export csv",
          url: `https://docs.google.com/spreadsheets/d/${docMatch[1]}/export?format=csv&gid=${LESSONS_GID}`,
        },
        {
          label: "gviz csv",
          url: `https://docs.google.com/spreadsheets/d/${docMatch[1]}/gviz/tq?tqx=out:csv&gid=${LESSONS_GID}`,
        },
      );
    }
    const attempts = [];

    // Candidatos testados em SEQUÊNCIA (ordem de prioridade importa —
    // fallbacks genéricos só devem ser usados se o candidato correto falhar)
    for (const candidate of candidates) {
      const result = await fetchWithFallback(candidate.url);
      if (!result.ok) {
        attempts.push(
          ...(result.attempts || []).map((a) => `${candidate.label}: ${a}`),
        );
        continue;
      }
      if (looksLikeHtmlPayload(result.text)) {
        attempts.push(`${candidate.label}: resposta HTML`);
        continue;
      }
      const parsed = Papa.parse(result.text, {
        header: true,
        skipEmptyLines: true,
      });
      const lessons = parseLessonsRows(parsed.data);
      if (!lessons.length) {
        attempts.push(`${candidate.label}: CSV sem aulas reconhecíveis`);
        continue;
      }
      allLessons = lessons;
      console.log(
        `✓ aulas carregadas (${allLessons.length}) via ${candidate.label}`,
      );
      break;
    }

    if (!allLessons.length) {
      console.warn(
        "Não foi possível carregar aulas para o calendário. Tentativas:",
        attempts,
      );
    }
  } catch (err) {
    console.error("Erro ao carregar aulas:", err);
  }
  // Re-render so dots/show graph/cards if a student is already selected
  renderCalendar(currentDate);
  if (currentStudent) {
    renderStudentGraph(currentStudent);
    renderLessonCarousel(currentStudent);
  }
}

async function loadOccurrences(rawUrl) {
  allOccurrences = [];
  try {
    const normalized = normalizeCsvUrl(rawUrl);
    if (!normalized || !isValidHttpUrl(normalized)) return;

    const parsedUrl = new URL(normalized);
    const candidates = [];
    const attempts = [];

    // ── 1) Estratégia mais confiável: busca por GID direto ──
    const pubMatch = parsedUrl.pathname.match(
      /\/spreadsheets\/d\/e\/([a-zA-Z0-9-_]+)/,
    );
    if (pubMatch && OCCURRENCES_GID) {
      const pubBase = `https://docs.google.com/spreadsheets/d/e/${pubMatch[1]}`;
      candidates.push({
        label: `pub gid ${OCCURRENCES_GID}`,
        url: `${pubBase}/pub?output=csv&gid=${OCCURRENCES_GID}&single=true`,
      });
      candidates.push({
        label: `pub gviz gid ${OCCURRENCES_GID}`,
        url: `${pubBase}/gviz/tq?tqx=out:csv&gid=${OCCURRENCES_GID}`,
      });
    }

    const docMatch =
      !pubMatch &&
      parsedUrl.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{20,})/);
    if (docMatch && OCCURRENCES_GID) {
      const docBase = `https://docs.google.com/spreadsheets/d/${docMatch[1]}`;
      candidates.push({
        label: `export gid ${OCCURRENCES_GID}`,
        url: `${docBase}/export?format=csv&gid=${OCCURRENCES_GID}`,
      });
      candidates.push({
        label: `gviz gid ${OCCURRENCES_GID}`,
        url: `${docBase}/gviz/tq?tqx=out:csv&gid=${OCCURRENCES_GID}`,
      });
    }

    // ── 2) Fallback: busca por nome da aba ──
    OCCURRENCES_SHEETS.forEach((sheetName) => {
      const base = new URL(parsedUrl.toString());
      base.searchParams.set("output", "csv");
      base.searchParams.set("single", "true");
      base.searchParams.set("sheet", sheetName);
      base.searchParams.delete("gid");
      candidates.push({ label: `sheet ${sheetName}`, url: base.toString() });
    });

    if (pubMatch) {
      const pubBase = `https://docs.google.com/spreadsheets/d/e/${pubMatch[1]}`;
      OCCURRENCES_SHEETS.forEach((sheetName) => {
        candidates.push({
          label: `pub ${sheetName}`,
          url: `${pubBase}/pub?output=csv&sheet=${encodeURIComponent(sheetName)}`,
        });
      });
    }

    for (const candidate of candidates) {
      const result = await fetchWithFallback(candidate.url);
      if (!result.ok) {
        attempts.push(
          ...(result.attempts || []).map((a) => `${candidate.label}: ${a}`),
        );
        continue;
      }

      const text = result.text;
      if (looksLikeHtmlPayload(text)) {
        attempts.push(`${candidate.label}: resposta HTML`);
        continue;
      }
      const parsed = Papa.parse(text, { header: true, skipEmptyLines: true });
      console.log(
        `[ocorrências] tentando ${candidate.label}: ${parsed.data.length} linhas, colunas:`,
        parsed.data.length ? Object.keys(parsed.data[0]).join(", ") : "(vazio)",
      );
      const parsedOccurrences = parseOccurrencesRows(parsed.data);
      if (!parsedOccurrences.length) {
        attempts.push(
          `${candidate.label}: CSV sem colunas/linhas de ocorrências reconhecíveis`,
        );
        continue;
      }

      allOccurrences = parsedOccurrences;
      console.log(
        `✓ ocorrências carregadas (${allOccurrences.length}) via ${candidate.label}`,
      );
      break;
    }

    if (!allOccurrences.length) {
      console.warn(
        "Não foi possível carregar ocorrências. Tentativas:",
        attempts,
      );
    }
  } catch (err) {
    console.error("Erro ao carregar ocorrências:", err);
  }

  if (currentStudent) {
    renderOccurrencesTable(currentStudent);
    renderLessonCarousel(currentStudent);
  }
}

function initCalendar() {
  renderCalendar(currentDate);
  document.getElementById("calendar-prev").addEventListener("click", () => {
    currentDate = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth() - 1,
      1,
    );
    hideLessonPanel();
    renderCalendar(currentDate);
  });
  document.getElementById("calendar-next").addEventListener("click", () => {
    currentDate = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth() + 1,
      1,
    );
    hideLessonPanel();
    renderCalendar(currentDate);
  });
  document.getElementById("calendar-today").addEventListener("click", () => {
    currentDate = new Date();
    hideLessonPanel();
    renderCalendar(currentDate);
  });
  document
    .getElementById("lp-close")
    .addEventListener("click", hideLessonPanel);
  document.getElementById("lp-prev").addEventListener("click", () => {
    if (lpCurrentIndex > 0) {
      lpCurrentIndex--;
      fillLessonPanel(lpCurrentLessons[lpCurrentIndex]);
      updateLpNav();
    }
  });
  document.getElementById("lp-next").addEventListener("click", () => {
    if (lpCurrentIndex < lpCurrentLessons.length - 1) {
      lpCurrentIndex++;
      fillLessonPanel(lpCurrentLessons[lpCurrentIndex]);
      updateLpNav();
    }
  });
}

function renderCalendar(date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();

  const monthNames = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
  ];
  document.getElementById("calendar-title").textContent =
    `${monthNames[month]} ${year}`;

  const daysContainer = document.getElementById("calendar-days");
  daysContainer.innerHTML = "";
  selectedDayEl = null;

  // Empty cells before month start
  for (let i = 0; i < firstDay; i++) {
    const dayDiv = document.createElement("div");
    dayDiv.className = "calendar-day other-month";
    daysContainer.appendChild(dayDiv);
  }

  const today = new Date();

  for (let day = 1; day <= daysInMonth; day++) {
    const dayDiv = document.createElement("div");
    dayDiv.className = "calendar-day";

    const isToday =
      day === today.getDate() &&
      month === today.getMonth() &&
      year === today.getFullYear();
    if (isToday) dayDiv.classList.add("today");

    const lessons = getLessonsForDay(year, month, day);

    const numSpan = document.createElement("div");
    numSpan.className = "calendar-day-number";
    numSpan.textContent = day;
    dayDiv.appendChild(numSpan);

    if (lessons.length > 0) {
      dayDiv.classList.add("has-lessons");

      // Border coloring based on the first lesson of the day
      const dKey = (lessons[0].disciplina || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
      const mainColor = discColor(lessons[0].disciplina);

      dayDiv.style.borderWidth = "1px";
      dayDiv.style.borderStyle = "solid";
      dayDiv.style.background = "transparent";

      if (dKey === "geografia") {
        dayDiv.style.borderColor = "var(--t-blue)";
      } else if (dKey === "sociologia") {
        dayDiv.style.borderColor = "var(--t-pink)";
      } else {
        // Fallback for other disciplines using color-mix for opacity on the border
        dayDiv.style.borderColor = `color-mix(in srgb, ${mainColor} 35%, transparent)`;
      }

      // Colored dots per discipline
      const dotsWrap = document.createElement("div");
      dotsWrap.className = "calendar-dots";
      const seen = new Set();
      lessons.forEach((l) => {
        const key = (l.disciplina || "").toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          const dot = document.createElement("div");
          dot.className = "calendar-dot";
          dot.style.background = discColor(l.disciplina);
          dot.title = l.disciplina;
          dotsWrap.appendChild(dot);
        }
      });
      dayDiv.appendChild(dotsWrap);

      dayDiv.addEventListener("click", () => {
        // deselect previous
        if (selectedDayEl && selectedDayEl !== dayDiv) {
          selectedDayEl.classList.remove("selected");
          selectedDayEl.style.borderColor = selectedDayEl.dataset.origBorder;
        }

        if (selectedDayEl === dayDiv) {
          // toggle off
          dayDiv.classList.remove("selected");
          dayDiv.style.borderColor = mainColor; // restore orig border color
          selectedDayEl = null;
          hideLessonPanel();
          return;
        }

        // Select current
        if (!dayDiv.dataset.origBorder) {
          dayDiv.dataset.origBorder = mainColor;
        }
        dayDiv.classList.add("selected");
        dayDiv.style.borderColor = "var(--accent)";
        selectedDayEl = dayDiv;

        showLessonPanel(lessons);
      });
    }

    daysContainer.appendChild(dayDiv);
  }
}

function getLessonsForDay(year, month, day) {
  if (!currentStudent || !allLessons.length) return [];
  const studentTurma = normalizeTurma(currentStudent.turma);
  if (!studentTurma) return [];

  return allLessons.filter((lesson) => {
    if (!lesson.data) return false;
    const parts = lesson.data.match(/(\d{1,2})\D+(\d{1,2})(?:\D+(\d{2,4}))?/);
    if (!parts) return false;

    const lDay = parseInt(parts[1], 10);
    const lMonth = parseInt(parts[2], 10) - 1;
    const lYearRaw = parts[3] ? parseInt(parts[3], 10) : null;
    const lYear =
      lYearRaw !== null && lYearRaw < 100 ? 2000 + lYearRaw : lYearRaw;
    if (lDay !== day || lMonth !== month) return false;
    if (lYear !== null && lYear !== year) return false;
    if (normalizeTurma(lesson.turma) !== studentTurma) return false;
    return true;
  });
}

function showLessonPanel(lessons) {
  lpCurrentLessons = lessons;
  lpCurrentIndex = 0;
  fillLessonPanel(lessons[0]);
  updateLpNav();
  const panel = document.getElementById("lesson-panel");
  panel.classList.remove("visible");
  // Force reflow for animation restart
  void panel.offsetWidth;
  panel.classList.add("visible");
}

function fillLessonPanel(lesson) {
  const color = discColor(lesson.disciplina);
  document.getElementById("lp-dot").style.background = color;
  document.getElementById("lp-title-text").textContent =
    lesson.codigo || lesson.disciplina || "aula";
  document.getElementById("lp-data").textContent = lesson.data || "—";
  document.getElementById("lp-turma").textContent = lesson.turma || "—";
  document.getElementById("lp-escola").textContent = lesson.escola || "—";
  document.getElementById("lp-disc").textContent = lesson.disciplina || "—";
  document.getElementById("lp-periodos").textContent = lesson.periodos || "—";
  document.getElementById("lp-codigo").textContent = lesson.codigo || "—";

  const occRow = document.getElementById("lp-row-occ");
  if (lesson.codigoOcorrenciaLabel) {
    document.getElementById("lp-codigo-ocorrencia").textContent = lesson.codigoOcorrenciaLabel;
    occRow.style.display = "flex";
  } else {
    occRow.style.display = "none";
  }

  const avRow = document.getElementById("lp-row-av");
  if (lesson.avaliacao) {
    document.getElementById("lp-avaliacao").textContent = lesson.avaliacao;
    avRow.style.display = "flex";
  } else {
    avRow.style.display = "none";
  }

  const parRow = document.getElementById("lp-row-par");
  if (lesson.parecer) {
    document.getElementById("lp-parecer").textContent = lesson.parecer;
    parRow.style.display = "flex";
  } else {
    parRow.style.display = "none";
  }

  const habRow = document.getElementById("lp-row-hab");
  if (lesson.habilidades) {
    document.getElementById("lp-habilidades").textContent = lesson.habilidades;
    habRow.style.display = "flex";
  } else {
    habRow.style.display = "none";
  }

  const objRow = document.getElementById("lp-row-obj");
  if (lesson.objetos) {
    document.getElementById("lp-objetos").textContent = lesson.objetos;
    objRow.style.display = "flex";
  } else {
    objRow.style.display = "none";
  }

  const reportRow = document.getElementById("lp-report-row");
  const reportLink = document.getElementById("lp-report-link");
  if (reportRow && reportLink) {
    const url = lessonReportUrl(lesson);
    if (url) {
      reportLink.href = url;
      reportRow.style.display = "block";
    } else {
      reportRow.style.display = "none";
    }
  }
}


function updateLpNav() {
  const nav = document.getElementById("lp-nav");
  if (lpCurrentLessons.length > 1) {
    nav.style.display = "flex";
    document.getElementById("lp-nav-label").textContent =
      `${lpCurrentIndex + 1} / ${lpCurrentLessons.length}`;
    document.getElementById("lp-prev").style.opacity =
      lpCurrentIndex === 0 ? "0.3" : "1";
    document.getElementById("lp-next").style.opacity =
      lpCurrentIndex === lpCurrentLessons.length - 1 ? "0.3" : "1";
  } else {
    nav.style.display = "none";
  }
}

function hideLessonPanel() {
  const lp = document.getElementById("lesson-panel");
  if (lp) lp.classList.remove("visible");
  if (selectedDayEl) {
    selectedDayEl.classList.remove("selected");
    selectedDayEl = null;
  }
}

/* ═══════════════════════════════════════════════════════════
            DATA LOADING
         ═══════════════════════════════════════════════════════════ */

// Cache em sessionStorage para evitar re-fetches na mesma sessão
const SESSION_CACHE_TTL = 5 * 60 * 1000; // 5 minutos
function cacheKey(url) {
  // Chave baseada na URL completa — sem truncar para evitar colisões
  let h = 0;
  for (let i = 0; i < url.length; i++) {
    h = (Math.imul(31, h) + url.charCodeAt(i)) | 0;
  }
  // Combina hash numérico + sufixo da URL para unicidade extra
  const suffix = url.replace(/[^a-z0-9]/gi, "").slice(-20);
  return "dash_" + (h >>> 0).toString(36) + "_" + suffix;
}
function cacheGet(url) {
  try {
    const raw = sessionStorage.getItem(cacheKey(url));
    if (!raw) return null;
    const { ts, text } = JSON.parse(raw);
    if (Date.now() - ts > SESSION_CACHE_TTL) {
      sessionStorage.removeItem(cacheKey(url));
      return null;
    }
    return text;
  } catch {
    return null;
  }
}
function cacheSet(url, text) {
  try {
    sessionStorage.setItem(
      cacheKey(url),
      JSON.stringify({ ts: Date.now(), text }),
    );
  } catch { }
}

// Fetch com timeout individual
async function fetchWithTimeout(url, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: "no-store", signal: ctrl.signal });
    clearTimeout(tid);
    if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
    const text = await res.text();
    if (!text.trim()) return { ok: false, reason: "vazio" };
    if (looksLikeHtmlPayload(text))
      return { ok: false, reason: "resposta HTML" };
    return { ok: true, text };
  } catch (e) {
    clearTimeout(tid);
    return {
      ok: false,
      reason: e.name === "AbortError" ? "timeout" : e.message,
    };
  }
}

// Tenta todos os proxies em paralelo, retorna o primeiro que responder com sucesso
async function fetchWithFallback(url, { useCache = true } = {}) {
  if (useCache) {
    const cached = cacheGet(url);
    if (cached) {
      console.log(`✓ cache: ${url.slice(0, 80)}`);
      return { ok: true, text: cached };
    }
  }

  const preferProxy =
    window.location.protocol === "file:" && isGoogleSheetsLikeUrl(url);
  const proxies = [];
  if (!preferProxy) {
    proxies.push({ name: "direto", url, timeoutMs: 8000 });
  }
  if (isGoogleSheetsLikeUrl(url)) {
    proxies.push({
      name: "codetabs",
      url: toCodeTabsProxyUrl(url),
      timeoutMs: 12000,
    });
  }
  if (!proxies.length) {
    proxies.push({ name: "direto", url, timeoutMs: 8000 });
  }

  // Dispara todos em paralelo com um pequeno escalonamento
  const promises = proxies.map(
    (p, i) =>
      new Promise((resolve) => {
        setTimeout(async () => {
          const result = await fetchWithTimeout(p.url, p.timeoutMs || 8000);
          resolve({ ...result, name: p.name });
        }, i * 150); // 0ms, 150ms, 300ms
      }),
  );

  // Retorna assim que o primeiro tiver sucesso
  const attempts = [];
  return new Promise((resolve) => {
    let settled = false;
    let done = 0;
    promises.forEach((p) => {
      p.then((result) => {
        done++;
        if (result.ok && !settled) {
          settled = true;
          const text = unwrapFetchedText(result.name, result.text);
          console.log(`✓ ${result.name}: ${url.slice(0, 80)}`);
          cacheSet(url, text);
          resolve({ ok: true, text });
        } else if (!result.ok) {
          attempts.push(`${result.name}: ${result.reason}`);
        }
        if (done === promises.length && !settled) {
          resolve({ ok: false, attempts });
        }
      });
    });
  });
}

async function fetchAndParseStudents(url) {
  const result = await fetchWithFallback(url, { useCache: false });
  if (!result.ok) return null;
  let csv = result.text;
  if (looksLikeHtmlPayload(csv)) return null;
  if (csv.includes("Ã©") || csv.includes("Ã£")) {
    csv = csv
      .replace(/Ã¢/g, "â")
      .replace(/Ã£/g, "ã")
      .replace(/Ã©/g, "é")
      .replace(/Ã¨/g, "è")
      .replace(/Ã­/g, "í")
      .replace(/Ã³/g, "ó")
      .replace(/Ãº/g, "ú")
      .replace(/Ã§/g, "ç");
  }
  const parsed = Papa.parse(csv, { header: true, skipEmptyLines: true });
  const students = processRows(parsed.data);
  return students.length ? { students, url } : null;
}

async function loadData(rawUrl) {
  statusDot("load");
  try {
    const normalized = normalizeCsvUrl(rawUrl);
    if (!normalized) throw new Error("nenhuma url informada.");
    if (!isValidHttpUrl(normalized)) {
      throw new Error(
        "url inválida. use um link público do google sheets (csv).",
      );
    }

    localStorage.setItem(LS_KEY, normalized);

    // Gera candidatos de abas a tentar
    const parsedUrl = new URL(normalized);
    const candidateUrls = [];
    pushUniqueUrl(candidateUrls, normalized);

    const pubMatch = parsedUrl.pathname.match(
      /\/spreadsheets\/d\/e\/([a-zA-Z0-9-_]+)/,
    );
    const docMatch = !pubMatch
      ? parsedUrl.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)
      : null;
    const requestedSheet = parsedUrl.searchParams.get("sheet");

    if (pubMatch) {
      const pubBase = `https://docs.google.com/spreadsheets/d/e/${pubMatch[1]}/pub`;
      COMMON_STUDENT_GIDS.forEach((gid) => {
        pushUniqueUrl(
          candidateUrls,
          `${pubBase}?output=csv&gid=${gid}&single=true`,
        );
      });
      if (requestedSheet) {
        pushUniqueUrl(
          candidateUrls,
          `${pubBase}?output=csv&sheet=${encodeURIComponent(requestedSheet)}`,
        );
      }
      COMMON_STUDENT_SHEETS.forEach((sheetName) => {
        pushUniqueUrl(
          candidateUrls,
          `${pubBase}?output=csv&sheet=${encodeURIComponent(sheetName)}`,
        );
      });
    } else if (docMatch) {
      const docBase = `https://docs.google.com/spreadsheets/d/${docMatch[1]}`;
      COMMON_STUDENT_GIDS.forEach((gid) => {
        pushUniqueUrl(
          candidateUrls,
          `${docBase}/export?format=csv&gid=${gid}`,
        );
      });
    }

    let allStudentsFound = null;
    const targetToken = pendingAlunoId ? normalizeToken(pendingAlunoId) : "";

    for (const candidateUrl of candidateUrls) {
      const res = await fetchAndParseStudents(candidateUrl);
      if (!res) continue;
      console.log(
        `[loadData] aba carregada (${res.students.length} alunos) via ${candidateUrl.slice(0, 80)}`,
      );
      // Se temos token alvo, verifica se está nessa aba
      if (targetToken) {
        const found = res.students.find(
          (s) =>
            s.tokenKey === targetToken ||
            normalizeToken(s.token || "") === targetToken ||
            normalizeToken(s.id || "") === targetToken,
        );
        if (found) {
          console.log(
            `[loadData] ✓ token ${targetToken} encontrado em: ${candidateUrl.slice(0, 80)}`,
          );
          allStudentsFound = res;
          break;
        }
        console.log(
          `[loadData] token ${targetToken} NÃO nessa aba, tentando próxima...`,
        );
      } else {
        allStudentsFound = res;
        break;
      }
    }

    if (!allStudentsFound) {
      // Fallback: usa primeira aba que tiver alunos
      for (const candidateUrl of candidateUrls) {
        const res = await fetchAndParseStudents(candidateUrl);
        if (res) {
          allStudentsFound = res;
          break;
        }
      }
    }

    if (!allStudentsFound || !allStudentsFound.students.length) {
      throw new Error(
        "nenhum estudante encontrado em nenhuma aba da planilha.",
      );
    }

    allStudents = allStudentsFound.students;

    // Show filters
    const emptyEl = document.getElementById("empty");
    if (emptyEl) emptyEl.style.display = "none";
    const filterRow = document.getElementById("header-filter-row");
    if (filterRow) filterRow.classList.add("visible");

    setupFilters();
    filteredStudents = [...allStudents];
    fillStudentSelect(filteredStudents);

    const studentSelect = document.getElementById("student-select");
    if (!pendingAlunoId && studentSelect && studentSelect.value) {
      studentSelect.dispatchEvent(new Event("change"));
    }

    // Aplica o filtro de aluno IMEDIATAMENTE, sem esperar aulas/ocorrências
    if (pendingAlunoId) {
      aplicarFiltroAutomatico(pendingAlunoId);
      pendingAlunoId = "";
    }

    // Carrega aulas e ocorrências em PARALELO (não bloqueia a exibição do aluno)
    await Promise.all([loadLessons(normalized), loadOccurrences(normalized)]);
    statusDot("ok");
  } catch (err) {
    console.error(err);
    statusDot("err");
    alert("erro ao carregar dados:\n" + err.message);
  }
}

function bindUiEvents() {
  // ── LOAD BUTTON ──────────────────────────────────────────
  const urlInput = document.getElementById("url-input");
  const btnLoad = document.getElementById("btn-load");
  const btnClear = document.getElementById("btn-clear");

  if (btnLoad && urlInput) {
    btnLoad.addEventListener("click", () => loadData(urlInput.value));
  }
  if (urlInput) {
    urlInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") loadData(urlInput.value);
    });
  }
  if (btnClear && urlInput) {
    btnClear.addEventListener("click", () => {
      urlInput.value = "";
      localStorage.removeItem(LS_KEY);
      resetDashboard();
    });
  }

  const selTurma = document.getElementById("sel-turma");
  const selAno = document.getElementById("sel-ano");
  const selTurno = document.getElementById("sel-turno");
  if (selTurma) selTurma.addEventListener("change", onFilterChange);
  if (selAno) selAno.addEventListener("change", onFilterChange);
  if (selTurno) selTurno.addEventListener("change", onFilterChange);

  const studentSelect = document.getElementById("student-select");
  if (studentSelect) {
    studentSelect.addEventListener("change", () => {
      const id = studentSelect.value;
      if (!id) {
        currentStudent = null;
        setStudentHeading(null);
        const content = document.getElementById("content");
        if (content) content.classList.remove("visible");
        renderOccurrencesTable(null);
        return;
      }
      const pool = filteredStudents.length ? filteredStudents : allStudents;
      const target = normalizeToken(id);
      // option.value é s.tokenKey (já normalizado) — busca pelo mesmo campo
      const student =
        pool.find((s) => s.tokenKey === target) ||
        pool.find((s) => normalizeToken(s.token || "") === target) ||
        pool.find((s) => normalizeToken(s.id || "") === target) ||
        pool.find((s) => normalizeToken(s.nome || "") === target);
      console.log("[select] id selecionado:", id, "→ target:", target);
      console.log(
        "[select] aluno encontrado:",
        student
          ? `${student.nome} (token:${student.token}, id:${student.id})`
          : "NENHUM",
      );
      if (student) renderStudent(student);
    });
  }

  // ── OCCURRENCE MODAL & FILTER ──────────────────────────
  const occClear = document.getElementById("occ-clear-filter");
  if (occClear) {
    occClear.addEventListener("click", () => clearOccurrenceFilter());
  }

  const occClose = document.getElementById("occ-modal-close");
  if (occClose) occClose.addEventListener("click", closeOccurrenceModal);

  const occModal = document.getElementById("occurrence-modal");
  if (occModal) {
    occModal.addEventListener("click", (e) => {
      if (e.target === occModal) closeOccurrenceModal();
    });
  }

  document.querySelectorAll(".occ-sort").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.key;
      if (occurrenceSort.key === key) {
        occurrenceSort.dir = occurrenceSort.dir === "asc" ? "desc" : "asc";
      } else {
        occurrenceSort.key = key;
        occurrenceSort.dir = "asc";
      }
      renderOccurrencesTable(currentStudent);
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initCalendar();
  bindUiEvents();
  resizeGraphToCalendar();

  const menuToggle = document.getElementById("menu-toggle");
  if (menuToggle) {
    menuToggle.addEventListener("click", () => {
      document.body.classList.toggle("header-collapsed");
      setTimeout(drawConnections, 400);
    });
  }

  const graphInfoClose = document.querySelector(
    "#grafo-info-panel .grafo-info-close",
  );
  if (graphInfoClose) {
    graphInfoClose.addEventListener("click", () => {
      const infoPanel = document.getElementById("grafo-info-panel");
      if (infoPanel) infoPanel.style.display = "none";
      dashActiveNode = null;
    });
  }

  const graphReportBtn = document.querySelector(
    "#grafo-report-container .grafo-report-btn",
  );
  if (graphReportBtn) {
    graphReportBtn.addEventListener("click", openNodeReport);
  }

  // auto-load — students receive a direct link
  try {
    for (const k of Object.keys(sessionStorage)) {
      if (k.startsWith("dash_")) sessionStorage.removeItem(k);
    }
  } catch { }

  // ── SUPABASE MODE: carrega direto do banco ──
  if (window.SUPABASE_CONFIG) {
    const urlInput = document.getElementById("url-input");
    const urlBar = document.getElementById("header-controls");
    if (urlBar) urlBar.style.display = "none";
    if (urlInput) urlInput.value = "";
    loadDataFromSupabase();
  } else {
    const urlInput = document.getElementById("url-input");
    if (pendingAlunoId) {
      if (urlInput) urlInput.value = STUDENT_CSV_URL;
      loadData(STUDENT_CSV_URL);
    } else {
      const savedUrl = localStorage.getItem(LS_KEY);
      if (savedUrl) {
        if (urlInput) urlInput.value = savedUrl;
        loadData(savedUrl);
      } else if (STUDENT_CSV_URL) {
        if (urlInput) urlInput.value = STUDENT_CSV_URL;
        loadData(STUDENT_CSV_URL);
      } else {
        resetDashboard();
      }
    }
  }
});

// ── THEME TOGGLE ────────────────────────────────────────
(function () {
  const html = document.documentElement;
  const btn = document.getElementById("themeToggle");
  const lbl = document.getElementById("themeLabel");

  function applyTheme(theme) {
    html.setAttribute("data-theme", theme);
    if (lbl) lbl.textContent = theme === "dark" ? "modo claro" : "modo escuro";
    localStorage.setItem("theme", theme);
  }

  const saved = localStorage.getItem("theme");
  if (saved) applyTheme(saved);

  if (btn) {
    btn.addEventListener("click", () => {
      const current = html.getAttribute("data-theme") || "light";
      applyTheme(current === "dark" ? "light" : "dark");
    });
  }
})();
