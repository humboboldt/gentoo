/* ═══════════════════════════════════════════════════════════════
           SUPABASE CONFIG (from localStorage, set by dashboard - local.html)
        ═══════════════════════════════════════════════════════════════ */
if (!window.SUPABASE_CONFIG) {
    try {
        const _sb = localStorage.getItem("SUPABASE_CONFIG");
        if (_sb) window.SUPABASE_CONFIG = JSON.parse(_sb);
    } catch (e) { /* ignore */ }
}

/* ═══════════════════════════════════════════════════════════════
           CONSTANTS & STATE
        ═══════════════════════════════════════════════════════════════ */
const LS_KEY = "grafo_csv_url";
const DEFAULT_URL =
    "https://docs.google.com/spreadsheets/d/e/YOUR_SHEETS_PUB_ID/pub?gid=YOUR_GID&single=true&output=csv";

let graphInstance = null;
let allNodes = [];
let allEdges = [];
let activeFilter = "Todos";
let visibleTypes = new Set([
    "codigo",
    "objeto",
    "habilidade",
    "avaliacao",
    "ano",
    "turma",
    "escola",
]);
let visibleDisciplines = new Set();
let directNeighborIds = null; // Set of ids that should be fully visible, others faded
let clickedNodeId = null; // Specifically clicked node
let activeInfoNode = null;
let isTrackingInfoPanel = false;
let isInfoPanelManual = false;
let activeFilters = {
    ano: "",
    turma: "",
    escola: "",
    disciplina: "",
    objeto: "",
    habilidade: "",
    parecer: "",
    avaliacao: "",
    dateStart: null,
    dateEnd: null,
};
let showLabels = true;
const MOBILE_BREAKPOINT = 900;
let mobilePanelOpen = null; // null | 'filters' | 'legend'

/* Node type visual config */
const TYPE_CFG = {
    codigo: { color: null, baseR: 7, label: "Código" },
    ano: { color: "#06b6d4", baseR: 8, label: "Ano" },
    turma: { color: "#00a53e", baseR: 7, label: "Turma" },
    escola: { color: "#ec4899", baseR: 8, label: "Escola" },
    objeto: {
        color: "#f77216",
        baseR: 6,
        label: "Objetos do Conhecimento",
    },
    habilidade: { color: "#f97316", baseR: 5, label: "Habilidade" },
    avaliacao: { color: "#a855f7", baseR: 5, label: "Avaliação" },
};
const TOTAL_NODE_TYPES = Object.keys(TYPE_CFG).length;

/* ═══════════════════════════════════════════════════════════════
           COLOR PALETTE — deterministic HSL by discipline
        ═══════════════════════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════════════════════
        MINHAS CORES PERSONALIZADAS POR DISCIPLINA
        ═══════════════════════════════════════════════════════════════ */
const disciplinaColors = {
    geografia: "#4137ff",
    sociologia: "#e6001a",
    // ATENÇÃO: Os nomes aqui devem ser EXATAMENTE iguais aos que estão no seu Google Sheets (letras maiúsculas, acentos, etc)
};

function getNodeColor(node) {
    if (node.type === "codigo")
        return disciplinaColors[node.disciplina] || "#b1b1b1";
    return TYPE_CFG[node.type]?.color || "#b1b1b1";
}

function isMobileViewport() {
    return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`)
        .matches;
}

function closeMobilePanels() {
    mobilePanelOpen = null;
    const sideStack = document.getElementById("side-stack");
    const legend = document.getElementById("legend");
    const backdrop = document.getElementById(
        "mobile-panel-backdrop",
    );
    const btnFilters =
        document.getElementById("btn-mobile-filters");
    const btnLegend = document.getElementById("btn-mobile-legend");
    if (sideStack) sideStack.classList.remove("mobile-open");
    if (legend) {
        legend.classList.remove("mobile-open");
        legend.style.display = isMobileViewport()
            ? "none"
            : allNodes.length
              ? "block"
              : "none";
    }
    if (backdrop) backdrop.classList.remove("active");
    if (btnFilters) btnFilters.classList.remove("is-active");
    if (btnLegend) btnLegend.classList.remove("is-active");
}

function openMobilePanel(kind) {
    if (!isMobileViewport()) return;
    const sideStack = document.getElementById("side-stack");
    const legend = document.getElementById("legend");
    const backdrop = document.getElementById(
        "mobile-panel-backdrop",
    );
    const btnFilters =
        document.getElementById("btn-mobile-filters");
    const btnLegend = document.getElementById("btn-mobile-legend");
    if (!sideStack || !legend || !backdrop) return;

    if (mobilePanelOpen === kind) {
        closeMobilePanels();
        return;
    }

    closeMobilePanels();
    mobilePanelOpen = kind;
    backdrop.classList.add("active");

    if (kind === "filters") {
        sideStack.classList.add("mobile-open");
        if (btnFilters) btnFilters.classList.add("is-active");
    } else if (kind === "legend") {
        legend.classList.add("mobile-open");
        legend.style.display = "block";
        if (btnLegend) btnLegend.classList.add("is-active");
    }
}

function escapeHtmlText(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function uniqNonEmpty(values) {
    return [
        ...new Set(
            (values || [])
                .map((v) => (v || "").trim())
                .filter(Boolean),
        ),
    ];
}

function getEmptyStateMarkup() {
    return `
        <div class="empty-state-mark">
            <svg width="64" height="64" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="5" r="2.5" fill="currentColor" />
                <circle cx="5" cy="19" r="2.5" fill="currentColor" />
                <circle cx="19" cy="19" r="2.5" fill="currentColor" />
                <line x1="12" y1="7" x2="6.5" y2="17" stroke="currentColor" stroke-width="1.5" />
                <line x1="12" y1="7" x2="17.5" y2="17" stroke="currentColor" stroke-width="1.5" />
                <line x1="7" y1="19" x2="17" y2="19" stroke="currentColor" stroke-width="1.5" />
            </svg>
        </div>
        <span class="empty-state-kicker">mapa relacional das aulas</span>
        <p>visualize conexões entre aulas, objetos, habilidades e avaliações</p>
        <small>cole uma url publicada em csv do google sheets ou use a carga local do supabase para começar.</small>
    `;
}

function getDataDisciplines() {
    return [
        ...new Set(
            allNodes
                .filter(
                    (n) => n.type === "codigo" && n.disciplina,
                )
                .map((n) => n.disciplina),
        ),
    ];
}

function getScopeSummaryText() {
    const parts = [];

    if (activeFilters.disciplina)
        parts.push(`disciplina ${activeFilters.disciplina}`);
    if (activeFilters.ano)
        parts.push(`ano ${activeFilters.ano}`);
    if (activeFilters.turma)
        parts.push(`turma ${activeFilters.turma}`);
    if (activeFilters.escola)
        parts.push(`escola ${activeFilters.escola}`);
    if (activeFilters.objeto) parts.push("objeto filtrado");
    if (activeFilters.habilidade)
        parts.push("habilidade filtrada");
    if (activeFilters.avaliacao)
        parts.push("avaliação filtrada");
    if (activeFilters.dateStart || activeFilters.dateEnd)
        parts.push("período definido");

    const dataTypes = new Set(allNodes.map((n) => n.type));
    const visibleTypeCount = [...dataTypes].filter((type) =>
        visibleTypes.has(type),
    ).length;
    const hiddenTypeCount = Math.max(
        0,
        dataTypes.size - visibleTypeCount,
    );
    if (hiddenTypeCount > 0)
        parts.push(`${hiddenTypeCount} tipo(s) oculto(s)`);

    const hiddenDisciplines = getDataDisciplines().filter(
        (disc) => !visibleDisciplines.has(disc),
    ).length;
    if (hiddenDisciplines > 0)
        parts.push(`${hiddenDisciplines} disciplina(s) ocultas`);

    return parts.length
        ? parts.slice(0, 3).join(" · ")
        : "visualização completa";
}

function updateStats(nodes = [], edges = []) {
    const stats = document.getElementById("stats");
    if (!stats) return;

    const nodesEl = document.getElementById("stats-nodes");
    const linksEl = document.getElementById("stats-links");
    const typesEl = document.getElementById("stats-types");
    const scopeEl = document.getElementById("stats-scope");
    const dataTypes = new Set(allNodes.map((n) => n.type));
    const totalTypes = dataTypes.size || TOTAL_NODE_TYPES;
    const visibleTypeCount = [...dataTypes].filter((type) =>
        visibleTypes.has(type),
    ).length;

    if (nodesEl) nodesEl.textContent = String(nodes.length);
    if (linksEl) linksEl.textContent = String(edges.length);
    if (typesEl) {
        typesEl.textContent = `${
            totalTypes ? visibleTypeCount : 0
        }/${totalTypes}`;
    }
    if (scopeEl) {
        const scope = getScopeSummaryText();
        scopeEl.textContent = scope;
        scopeEl.title = scope;
    }
}

function normalizeCompareToken(value) {
    return String(value || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\bturma\b/g, "")
        .replace(/[^a-z0-9]+/g, "")
        .trim();
}

function parseParecerScore(rawParecer) {
    const raw = (rawParecer || "").trim();
    if (!raw) return null;
    const filledStars = (raw.match(/[★⭐]/g) || []).length;
    const emptyStars = (raw.match(/☆/g) || []).length;
    if (filledStars || emptyStars) {
        return Math.max(0, Math.min(5, filledStars));
    }
    const numericMatch = raw
        .replace(",", ".")
        .match(/-?\d+(?:\.\d+)?/);
    if (!numericMatch) return null;
    const n = Number(numericMatch[0]);
    if (!Number.isFinite(n)) return null;
    return Math.max(0, Math.min(5, n));
}

function formatScoreStars(score) {
    if (!Number.isFinite(score)) return "—";
    const filled = Math.max(0, Math.min(5, Math.round(score)));
    return "★".repeat(filled) + "☆".repeat(5 - filled);
}

function normalizeCsvUrl(rawUrl) {
    const raw = String(rawUrl || "").trim();
    if (!raw) return "";

    // Accept pasted text that contains a URL among other words.
    const embedded = raw.match(/(https?:\/\/[^\s]+|www\.[^\s]+)/i);
    let candidate = embedded ? embedded[1] : raw;
    candidate = candidate.replace(/^<|>$/g, "").trim();
    if (/^www\./i.test(candidate))
        candidate = `https://${candidate}`;

    try {
        const parsed = new URL(candidate);
        const host = parsed.hostname.toLowerCase();
        const path = parsed.pathname;

        // Already a CSV-ish endpoint, keep as-is.
        if (
            (
                parsed.searchParams.get("output") || ""
            ).toLowerCase() === "csv"
        )
            return parsed.toString();
        if (
            (
                parsed.searchParams.get("format") || ""
            ).toLowerCase() === "csv"
        )
            return parsed.toString();
        if (
            (parsed.searchParams.get("tqx") || "")
                .toLowerCase()
                .includes("out:csv")
        )
            return parsed.toString();

        // Convert common Google Sheets share/edit links to CSV export URL.
        if (
            host.includes("docs.google.com") &&
            path.includes("/spreadsheets/d/")
        ) {
            const m = path.match(
                /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/,
            );
            if (m && m[1]) {
                const gidFromSearch =
                    parsed.searchParams.get("gid");
                const gidFromHash = (parsed.hash.match(
                    /gid=(\d+)/i,
                ) || [])[1];
                const gid = gidFromSearch || gidFromHash || "0";
                return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${gid}`;
            }
        }

        return parsed.toString();
    } catch {
        return candidate;
    }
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

function summarizeFetchAttempts(attempts) {
    if (!attempts || !attempts.length)
        return "Sem detalhes disponíveis.";
    return attempts
        .slice(0, 4)
        .map((a) => `- ${a}`)
        .join("\n");
}

function classifyFetchFailure(attempts) {
    const joined = (attempts || []).join(" | ").toLowerCase();
    if (!joined) return "generic";
    if (
        joined.includes("could not resolve host") ||
        joined.includes("name not resolved") ||
        joined.includes("err_name_not_resolved")
    )
        return "dns";
    if (
        joined.includes("failed to fetch") ||
        joined.includes("networkerror") ||
        joined.includes("network error") ||
        joined.includes("typeerror")
    )
        return "network";
    if (joined.includes("http 403") || joined.includes("forbidden"))
        return "forbidden";
    if (joined.includes("http 404")) return "not_found";
    return "generic";
}

async function fetchCsvWithFallback(fetchUrl) {
    const proxyUrls = [
        { name: "direto", url: fetchUrl },
        {
            name: "allorigins",
            url: `https://api.allorigins.win/raw?url=${encodeURIComponent(fetchUrl)}`,
        },
        {
            name: "cors-anywhere",
            url: `https://cors-anywhere.herokuapp.com/${fetchUrl}`,
        },
        {
            name: "corsproxy.io",
            url: `https://corsproxy.io/?url=${encodeURIComponent(fetchUrl)}`,
        },
        {
            name: "thingproxy",
            url: `https://thingproxy.freehostip.com/fetch/${fetchUrl}`,
        },
    ];

    const attempts = [];
    console.log("Tentando carregar CSV de:", fetchUrl);

    for (const endpoint of proxyUrls) {
        try {
            console.log(`Tentativa com ${endpoint.name}...`);
            const res = await fetch(endpoint.url, {
                cache: "no-store",
                mode: "cors",
                headers: { Accept: "text/csv" },
            });

            console.log(
                `${endpoint.name} retornou status: ${res.status}`,
            );

            if (!res.ok) {
                attempts.push(
                    `${endpoint.name}: HTTP ${res.status}`,
                );
                continue;
            }

            const text = await res.text();
            if (!text || !text.trim()) {
                attempts.push(`${endpoint.name}: resposta vazia`);
                continue;
            }

            console.log(`✓ Sucesso com ${endpoint.name}!`);
            return {
                ok: true,
                text,
                source: endpoint.name,
                attempts,
            };
        } catch (err) {
            const errMsg =
                err && err.message ? err.message : String(err);
            console.error(`✗ Erro em ${endpoint.name}:`, errMsg);
            attempts.push(`${endpoint.name}: ${errMsg}`);
        }
    }

    console.error("Todos os proxies falharam:", attempts);
    return { ok: false, text: "", source: "", attempts };
}

function sortDateLikeDdMm(a, b) {
    const parse = (s) => {
        const m = (s || "").match(/^(\d{1,2})\/(\d{1,2})$/);
        if (!m) return Number.MAX_SAFE_INTEGER;
        const d = Number(m[1]);
        const mm = Number(m[2]);
        if (!d || !mm) return Number.MAX_SAFE_INTEGER;
        return mm * 100 + d;
    };
    return parse(a) - parse(b);
}

function extractHrefForReport(rawText) {
    const raw = (rawText || "").trim();
    if (!raw) return "";
    const m = raw.match(
        /(https?:\/\/[^\s|,;]+|(?:www\.|drive\.google\.com\/|docs\.google\.com\/)[^\s|,;]+)/i,
    );
    if (!m) return "";
    let href = m[1].trim().replace(/[),.;]+$/g, "");
    if (!/^https?:\/\//i.test(href)) href = `https://${href}`;
    return href;
}

function formatReportItem(rawText) {
    const raw = (rawText || "").trim();
    if (!raw) return "";
    const href = extractHrefForReport(raw);
    if (!href) return escapeHtmlText(raw);
    const label =
        raw
            .replace(href, "")
            .replace(/^[:|,\s-]+|[:|,\s-]+$/g, "")
            .trim() || "Abrir link";
    return `<a href="${escapeHtmlText(href)}" target="_blank" rel="noopener noreferrer" onclick="const w=window.open(this.href,'_blank','noopener,noreferrer'); if(!w){ location.href=this.href; } return false;">${escapeHtmlText(label)}</a>`;
}

function buildLessonReportHtml(group) {
    const normTurma = (value) => normalizeCompareToken(value);
    const groupTurmas = uniqNonEmpty(group.turmas || []);
    const turmaScope =
        groupTurmas.length === 1 ? normTurma(groupTurmas[0]) : "";
    const scopedRows = turmaScope
        ? (group.rows || []).filter(
              (r) => normTurma(r.turma) === turmaScope,
          )
        : group.rows || [];
    const rows = [...scopedRows].sort((a, b) => {
        const byDate = sortDateLikeDdMm(a.data, b.data);
        if (byDate !== 0) return byDate;
        return (a.turma || "").localeCompare(
            b.turma || "",
            "pt-BR",
        );
    });

    const reportTitle =
        group.reportTitle || group.codigo || "relatório";
    const reportMetaDisciplina =
        group.reportMetaDisciplina ||
        group.disciplina ||
        "Sem Disciplina";
    const reportMetaTipo = group.reportNodeTypeLabel || "";
    const relatedCodigos = uniqNonEmpty(group.relatedCodigos || []);
    const anos = uniqNonEmpty(group.anos || []).sort((a, b) =>
        a.localeCompare(b, "pt-BR"),
    );
    const datas = uniqNonEmpty(group.datas).sort(sortDateLikeDdMm);
    const turmas = uniqNonEmpty(group.turmas).sort((a, b) =>
        a.localeCompare(b, "pt-BR"),
    );
    const escolas = uniqNonEmpty(group.escolas || []).sort((a, b) =>
        a.localeCompare(b, "pt-BR"),
    );
    const objetos = uniqNonEmpty(group.objetos).sort((a, b) =>
        a.localeCompare(b, "pt-BR"),
    );
    const habilidades = uniqNonEmpty(group.habilidades).sort(
        (a, b) => a.localeCompare(b, "pt-BR"),
    );
    const avaliacoes = uniqNonEmpty(group.avaliacoes);
    const materiais = uniqNonEmpty(group.materiais);
    const expectativas = uniqNonEmpty(group.expectativas);
    const experiencias = uniqNonEmpty(group.experiencias);
    const analises = uniqNonEmpty(group.analises);

    const mediaParecer = group.parecerScores.length
        ? group.parecerScores.reduce((acc, n) => acc + n, 0) /
          group.parecerScores.length
        : null;
    const mediaParecerTxt =
        mediaParecer === null
            ? "—"
            : `${formatScoreStars(mediaParecer)} (${mediaParecer.toFixed(2).replace(".", ",")}/5)`;

    const fmtList = (items, mapper = (v) => escapeHtmlText(v)) => {
        if (!items.length) return '<p class="muted">—</p>';
        return `<ul>${items.map((v) => `<li>${mapper(v)}</li>`).join("")}</ul>`;
    };
    const findNodeByTypeAndLabel = (type, label) => {
        const normalized = String(label || "")
            .trim()
            .toLowerCase();
        if (!normalized) return null;
        return (
            allNodes.find(
                (n) =>
                    n.type === type &&
                    String(n.label || "")
                        .trim()
                        .toLowerCase() === normalized,
            ) || null
        );
    };
    const formatReportNodeRef = (value, type) => {
        const found = findNodeByTypeAndLabel(type, value);
        if (!found) return escapeHtmlText(value);
        return `<a href="#" class="report-nav-link" data-node-id="${found.id}">${escapeHtmlText(value)}</a>`;
    };
    const formatAvaliacaoReportItem = (value) => {
        const href = extractHrefForReport(value);
        if (href) return formatReportItem(value);
        return formatReportNodeRef(value, "avaliacao");
    };
    const escapeMd = (value) =>
        String(value ?? "")
            .replace(/\\/g, "\\\\")
            .replace(/`/g, "\\`")
            .replace(/\|/g, "\\|")
            .replace(/\r?\n/g, " ")
            .trim();
    const mdRawOrDash = (value) => {
        const clean = escapeMd(value);
        return clean || "—";
    };
    const mdLinkOrText = (
        rawText,
        fallbackLabel = "abrir link",
    ) => {
        const raw = String(rawText || "").trim();
        if (!raw) return "—";
        const href = extractHrefForReport(raw);
        if (!href) return mdRawOrDash(raw);
        const label =
            raw
                .replace(href, "")
                .replace(/^[:|,\s-]+|[:|,\s-]+$/g, "")
                .trim() || fallbackLabel;
        return `[${escapeMd(label)}](<${href}>)`;
    };
    const mdList = (
        title,
        items,
        mapper = (v) => mdRawOrDash(v),
    ) => {
        const clean = (items || [])
            .map((v) => mapper(v))
            .map((v) => String(v || "").trim())
            .filter(Boolean);
        const body = clean.length
            ? clean.map((v) => `- ${v}`).join("\n")
            : "- —";
        return `## ${title}\n\n${body}`;
    };

    const sinteseExperiencias = experiencias.length
        ? `Foram registradas ${experiencias.length} experiência(s) distribuídas em ${rows.length} aula(s), envolvendo ${objetos.length || 0} objeto(s) do conhecimento e ${habilidades.length || 0} habilidade(s).`
        : "Não há experiências de aprendizagem registradas para este código.";

    const sinteseAnalises = analises.length
        ? `Há ${analises.length} análise(s) textual(is) para este conjunto de aulas. O parecer médio calculado é ${mediaParecerTxt}.`
        : "Não há textos de análise registrados para este conjunto de aulas.";

    const aulasHtml = rows.length
        ? rows
              .map((r, idx) => {
                  const breve =
                      r.analise ||
                      r.observacao ||
                      r.experiencia ||
                      "Sem análise textual específica registrada.";
                  const cab = [`Aula ${idx + 1}`];
                  if (r.data) cab.push(r.data);
                  if (r.turma) cab.push(`Turma ${r.turma}`);
                  if (r.escola) cab.push(r.escola);
                  return `
            <div class="card">
                <h3>${escapeHtmlText(cab.join(" · "))}</h3>
                <p><strong>Parecer:</strong> ${escapeHtmlText(r.parecer || "—")}${Number.isFinite(r.parecerScore) ? ` (${r.parecerScore.toFixed(1).replace(".", ",")}/5)` : ""}</p>
                <p><strong>Experiência:</strong> ${escapeHtmlText(r.experiencia || "—")}</p>
                <p><strong>Análise breve:</strong> ${escapeHtmlText(breve)}</p>
            </div>
        `;
              })
              .join("")
        : '<p class="muted">Sem aulas detalhadas para este código.</p>';

    const markdownSections = [
        `# ${escapeMd(reportTitle)}`,
        "",
        reportMetaTipo ? `> tipo: ${escapeMd(reportMetaTipo)}` : "",
        `> disciplina: ${escapeMd(reportMetaDisciplina)}`,
        `> gerado em: ${escapeMd(new Date().toLocaleString("pt-BR"))}`,
        "",
        "## resumo geral",
        "",
        `- parecer geral: ${mdRawOrDash(mediaParecerTxt)}`,
        `- aulas no escopo: ${rows.length}`,
        `- códigos relacionados: ${relatedCodigos.length}`,
        "",
        mdList("anos", anos),
        "",
        mdList("datas", datas),
        "",
        mdList("turmas", turmas),
        "",
        mdList("escolas", escolas),
        "",
        mdList("aulas relacionadas", relatedCodigos),
        "",
        mdList("objetos do conhecimento", objetos),
        "",
        mdList("expectativas de aprendizagem", expectativas),
        "",
        mdList("material", materiais, (v) =>
            mdLinkOrText(v, "material"),
        ),
        "",
        mdList("avaliação", avaliacoes, (v) =>
            mdLinkOrText(v, "avaliação"),
        ),
        "",
        mdList("habilidades", habilidades),
        "",
        mdList("experiências de aprendizagem", experiencias),
        "",
        "## síntese das experiências",
        "",
        mdRawOrDash(sinteseExperiencias),
        "",
        "## síntese das análises",
        "",
        mdRawOrDash(sinteseAnalises),
        "",
        mdList("análises registradas", analises),
        "",
        "## análise por aula específica",
        "",
        rows.length
            ? rows
                  .map((r, idx) => {
                      const breve =
                          r.analise ||
                          r.observacao ||
                          r.experiencia ||
                          "Sem análise textual específica registrada.";
                      const cab = [`aula ${idx + 1}`];
                      if (r.data) cab.push(r.data);
                      if (r.turma) cab.push(`turma ${r.turma}`);
                      if (r.escola) cab.push(r.escola);
                      const parecerTxt = `${r.parecer || "—"}${Number.isFinite(r.parecerScore) ? ` (${r.parecerScore.toFixed(1).replace(".", ",")}/5)` : ""}`;
                      const habilidadesTxt =
                          (r.habilidades || [])
                              .map((h) => mdRawOrDash(h))
                              .filter(Boolean)
                              .join(" · ") || "—";
                      return [
                          `### ${escapeMd(cab.join(" · "))}`,
                          "",
                          "| campo | valor |",
                          "| --- | --- |",
                          `| parecer | ${mdRawOrDash(parecerTxt)} |`,
                          `| experiência | ${mdRawOrDash(r.experiencia)} |`,
                          `| objeto do conhecimento | ${mdRawOrDash(r.objeto)} |`,
                          `| habilidades | ${habilidadesTxt} |`,
                          `| avaliação | ${mdLinkOrText(r.avaliacao, "avaliação")} |`,
                          `| material | ${mdLinkOrText(r.material, "material")} |`,
                          `| expectativa | ${mdRawOrDash(r.expectativa)} |`,
                          `| análise breve | ${mdRawOrDash(breve)} |`,
                      ].join("\n");
                  })
                  .join("\n\n")
            : "- sem aulas detalhadas para este código.",
    ];
    const reportMarkdown =
        markdownSections
            .filter((v) => v !== null && v !== undefined)
            .join("\n")
            .replace(/\n{3,}/g, "\n\n")
            .trim() + "\n";

    return `<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtmlText(reportTitle)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
    <style>
        :root {
color-scheme: dark;
--bg: #181a1b;
--surface: #181a1b;
--surface2: #212425;
--border: #4e4f50;
--text: #e8e6e3;
--text-muted: #999;
--accent: #ace1ef;
--accent2: #d75f00;
--panel-bg: rgba(24, 26, 27, 0.9);
--panel-shadow: rgba(0, 0, 0, 0.3);
        }
        :root[data-theme="light"] {
color-scheme: light;
--bg: #fff;
--surface: #fff;
--surface2: #fafafa;
--border: #bfbfbf;
--text: #000;
--text-muted: #777;
--accent: #4137ff;
--accent2: #d75f00;
--panel-bg: rgba(255, 255, 255, 0.95);
--panel-shadow: none;
        }
        *,
        *::before,
        *::after {
box-sizing: border-box;
text-transform: lowercase !important;
        }
        html,
        body {
margin: 0;
background: var(--bg);
color: var(--text);
font: 14px/1.55 Manrope, ui-sans-serif, system-ui, sans-serif;
min-height: 100%;
        }
        body {
padding: 24px 24px 88px;
        }
        #report-toolbar {
position: fixed;
left: 0;
right: 0;
bottom: 16px;
display: flex;
justify-content: center;
gap: 10px;
z-index: 20;
pointer-events: none;
        }
        .report-theme-toggle {
display: inline-flex;
align-items: center;
gap: 8px;
background: var(--surface2);
color: var(--text);
border-radius: 0px;
border: 1px solid var(--border);
box-shadow: none;
backdrop-filter: none;
-webkit-backdrop-filter: none;
padding: 10px 12px;
font-size: 12px;
cursor: pointer;
user-select: none;
pointer-events: auto;
        }
        .report-theme-toggle input {
accent-color: var(--accent);
cursor: pointer;
        }
        .report-toolbar-btn {
background: var(--surface2);
color: var(--text);
border: 1px solid var(--border);
border-radius: 0px;
box-shadow: none;
backdrop-filter: none;
-webkit-backdrop-filter: none;
padding: 10px 12px;
font-size: 12px;
font-family: 'Manrope', sans-serif;
cursor: pointer;
pointer-events: auto;
        }
        .report-toolbar-btn:hover {
opacity: 0.9;
        }
        main {
max-width: 980px;
margin: 0 auto;
display: grid;
gap: 14px;
        }
        section {
background: var(--surface2);
border: 1px solid var(--border);
border-radius: 0px;
padding: 14px 16px;
box-shadow: none;
backdrop-filter: none;
-webkit-backdrop-filter: none;
        }
        h1, h2, h3 { margin: 0 0 8px; line-height: 1.3; font-family: 'Manrope', sans-serif; font-weight: 600; }
        h1 { font-size: 24px; }
        h2 { font-size: 16px; margin-top: 2px; }
        h3 { font-size: 14px; }
        .meta { color: var(--text-muted); font-size: 12px; }
        .triple-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px 14px; }
        .label { color: var(--text-muted); font-size: 12px; letter-spacing: .06em; margin-bottom: 4px; }
        @media (max-width: 760px) {
.triple-row { grid-template-columns: 1fr; }
        }
        .card {
border: 1px solid var(--border);
border-radius: 0px;
padding: 10px 12px;
margin-bottom: 8px;
background: var(--surface2);
box-shadow: none;
        }
        ul { margin: 0; padding-left: 18px; }
        p { margin: 0 0 8px; }
        .muted { color: var(--text-muted); }
        a { color: var(--text); text-decoration: none; word-break: break-all; }
        a:hover { color: var(--text); text-decoration: none; }
    </style>
</head>
<body>
    <main>
        <section>
<h1>${escapeHtmlText(reportTitle)}</h1>
<p class="meta">${escapeHtmlText(reportMetaTipo)}${reportMetaTipo ? " · " : ""}disciplina: ${escapeHtmlText(reportMetaDisciplina)} · gerado em ${new Date().toLocaleString("pt-BR")}</p>
        </section>

        <div class="triple-row">
<section><h2>datas</h2>${fmtList(datas)}</section>
<section><h2>turmas</h2>${fmtList(turmas, (v) => formatReportNodeRef(v, "turma"))}</section>
<section><h2>parecer geral</h2><p>${escapeHtmlText(mediaParecerTxt)}</p></section>
        </div>
        ${anos.length ? `<section><h2>anos</h2>${fmtList(anos, (v) => formatReportNodeRef(v, "ano"))}</section>` : ""}
        ${escolas.length ? `<section><h2>escolas</h2>${fmtList(escolas, (v) => formatReportNodeRef(v, "escola"))}</section>` : ""}
        ${relatedCodigos.length ? `<section><h2>aulas relacionadas</h2>${fmtList(relatedCodigos, (v) => formatReportNodeRef(v, "codigo"))}</section>` : ""}
        <section><h2>objetos do conhecimento</h2>${fmtList(objetos, (v) => formatReportNodeRef(v, "objeto"))}</section>
        <section><h2>expectativas de aprendizagem</h2>${fmtList(expectativas)}</section>
        <section><h2>material</h2>${fmtList(materiais, formatReportItem)}</section>
        <section><h2>avaliação</h2>${fmtList(avaliacoes, formatAvaliacaoReportItem)}</section>
        <section><h2>habilidades</h2>${fmtList(habilidades, (v) => formatReportNodeRef(v, "habilidade"))}</section>

        <section>
<h2>Experiências de Aprendizagem</h2>
${fmtList(experiencias)}
<p><strong>Síntese:</strong> ${escapeHtmlText(sinteseExperiencias)}</p>
        </section>

        <section>
<h2>Síntese das Análises</h2>
<p>${escapeHtmlText(sinteseAnalises)}</p>
${analises.length ? fmtList(analises) : ""}
        </section>

        <section>
<h2>Análise por Aula Específica</h2>
${aulasHtml}
        </section>
    </main>
    <div id="report-toolbar">
        <label class="report-theme-toggle">
<input type="checkbox" id="report-theme-toggle" />
modo claro
        </label>
        <button type="button" class="report-toolbar-btn" id="report-download-md">baixar markdown</button>
    </div>
    <script>
        (function () {
const reportMarkdown = ${JSON.stringify(reportMarkdown)};
const applyTheme = (theme) => {
    const normalizedTheme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', normalizedTheme);
    const toggle = document.getElementById('report-theme-toggle');
    if (toggle) toggle.checked = normalizedTheme === 'light';
};

const sanitizeFilePart = (value) => String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'relatorio';

const initialTheme = '__REPORT_THEME__' === 'light' ? 'light' : 'dark';
applyTheme(initialTheme);

const toggle = document.getElementById('report-theme-toggle');
if (toggle) {
    toggle.addEventListener('change', (e) => {
        applyTheme(e.target.checked ? 'light' : 'dark');
    });
}

const mdBtn = document.getElementById('report-download-md');
if (mdBtn) {
    mdBtn.addEventListener('click', () => {
        const blob = new Blob([reportMarkdown], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const reportFileBase = ${JSON.stringify(reportTitle || group.codigo || "relatorio")};
        a.download = sanitizeFilePart(reportFileBase) + '.md';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
    });
}

document.addEventListener('click', (event) => {
    const link = event.target.closest('a.report-nav-link[data-node-id]');
    if (!link) return;
    event.preventDefault();
    const nodeId = Number(link.getAttribute('data-node-id'));
    if (!Number.isFinite(nodeId)) return;
    let handled = false;

    try {
        if (window.opener && typeof window.opener.openNodeReportById === 'function') {
            handled = !!window.opener.openNodeReportById(nodeId, window);
        }
    } catch (err) {
        handled = false;
    }

    if (!handled) {
        try {
            if (window.opener && typeof window.opener.postMessage === 'function') {
                window.opener.postMessage({ type: 'open-node-report', nodeId, reuseCurrentReport: true }, '*');
                handled = true;
            }
        } catch (err) {
            handled = false;
        }
    }

    if (!handled) {
        alert('não foi possível abrir o relatório do item (janela de origem indisponível).');
    }
});
        })();
    <\/script>
</body>
</html>`;
}

function buildNodeReportGroup(node) {
    const context = collectNodeContext(node);
    const cfg = TYPE_CFG[node.type] || {};
    const codigoRows = [];
    context.codigoNodes.forEach((c) => {
        const rows = c.reportSummary?.rows || [];
        rows.forEach((r) =>
            codigoRows.push({
                ...r,
                codigo: c.label,
                disciplina: c.disciplina,
            }),
        );
    });

    const normMatch = (value) =>
        normalizePanelValue(value).toLowerCase();
    const targetLabel = normMatch(node?.label);
    const targetParecerScore = parseParecerScore(node?.label || "");
    const rowMatchesNode = (row) => {
        if (!row || !targetLabel) return true;
        switch (node.type) {
            case "codigo":
                return normMatch(row.codigo) === targetLabel;
            case "ano":
                return normMatch(row.ano) === targetLabel;
            case "turma":
                return (
                    normalizeCompareToken(row.turma) ===
                    normalizeCompareToken(node.label)
                );
            case "escola":
                return normMatch(row.escola) === targetLabel;
            case "objeto":
                return normMatch(row.objeto) === targetLabel;
            case "habilidade":
                return (row.habilidades || []).some(
                    (h) => normMatch(h) === targetLabel,
                );
            case "avaliacao":
                return normMatch(row.avaliacao) === targetLabel;
            case "parecer":
                if (normMatch(row.parecer) === targetLabel)
                    return true;
                if (
                    Number.isFinite(targetParecerScore) &&
                    Number.isFinite(row.parecerScore)
                ) {
                    return (
                        Math.abs(
                            row.parecerScore - targetParecerScore,
                        ) < 1e-6
                    );
                }
                return false;
            default:
                return true;
        }
    };

    const scopedRows = codigoRows.filter(rowMatchesNode);
    const effectiveRows =
        node.type === "turma"
            ? scopedRows
            : scopedRows.length
              ? scopedRows
              : codigoRows;
    const scopedCodigos = uniqNonEmpty(
        effectiveRows.map((r) => r.codigo),
    );
    const scopedDisciplinas = uniqNonEmpty(
        effectiveRows.map((r) => r.disciplina),
    );
    const scopedAnos = uniqNonEmpty(
        effectiveRows.map((r) => r.ano),
    );
    const scopedDatas = uniqNonEmpty(
        effectiveRows.map((r) => r.data),
    );
    const scopedTurmas = uniqNonEmpty(
        effectiveRows.map((r) => r.turma),
    );
    const scopedEscolas = uniqNonEmpty(
        effectiveRows.map((r) => r.escola),
    );
    const scopedObjetos = uniqNonEmpty(
        effectiveRows.map((r) => r.objeto),
    );
    const scopedHabilidades = uniqNonEmpty(
        effectiveRows.flatMap((r) => r.habilidades || []),
    );
    const scopedAvaliacoes = uniqNonEmpty(
        effectiveRows.map((r) => r.avaliacao),
    );
    const scopedMateriais = uniqNonEmpty(
        effectiveRows.map((r) => r.material),
    );
    const scopedExpectativas = uniqNonEmpty(
        effectiveRows.map((r) => r.expectativa),
    );
    const scopedExperiencias = uniqNonEmpty(
        effectiveRows.map((r) => r.experiencia),
    );
    const scopedAnalises = uniqNonEmpty(
        effectiveRows.map((r) => r.analise),
    );
    const scopedParecerScores = effectiveRows
        .map((r) => r.parecerScore)
        .filter((score) => Number.isFinite(score));

    const mergedTurmas =
        node.type === "turma"
            ? uniqNonEmpty([node.label])
            : scopedTurmas.length
              ? scopedTurmas
              : [...context.turmas];

    return {
        codigo: node.label,
        reportTitle: node.label || cfg.label || node.type,
        reportMetaDisciplina: formatPanelTextList(
            scopedDisciplinas.length
                ? scopedDisciplinas
                : context.disciplinas,
            5,
        ),
        reportNodeTypeLabel: cfg.label || node.type,
        relatedCodigos: scopedCodigos.length
            ? scopedCodigos
            : [...context.codigos],
        anos: scopedAnos.length ? scopedAnos : [...context.anos],
        datas: scopedDatas.length
            ? scopedDatas
            : [...context.datas],
        turmas: mergedTurmas,
        escolas: scopedEscolas.length
            ? scopedEscolas
            : [...context.escolas],
        objetos: scopedObjetos.length
            ? scopedObjetos
            : [...context.objetos],
        habilidades: scopedHabilidades.length
            ? scopedHabilidades
            : [...context.habilidades],
        avaliacoes: scopedAvaliacoes.length
            ? scopedAvaliacoes
            : [...context.avaliacoes],
        materiais: scopedMateriais.length
            ? scopedMateriais
            : [...context.materiais],
        expectativas: scopedExpectativas.length
            ? scopedExpectativas
            : [...context.expectativas],
        experiencias: scopedExperiencias.length
            ? scopedExperiencias
            : [...context.experiencias],
        analises: scopedAnalises.length
            ? scopedAnalises
            : [...context.analises],
        parecerScores: scopedParecerScores.length
            ? scopedParecerScores
            : [...context.parecerScores],
        rows: effectiveRows,
    };
}

function openNodeReport(node, targetWindow = null) {
    if (!node) {
        alert("Relatório não disponível para este item.");
        return false;
    }
    const reportData = buildNodeReportGroup(node);
    const reportTheme = currentTheme === "light" ? "light" : "dark";
    const reportHtml = String(
        buildLessonReportHtml(reportData),
    ).replace(/__REPORT_THEME__/g, reportTheme);
    const blob = new Blob([reportHtml], {
        type: "text/html;charset=utf-8",
    });
    const blobUrl = URL.createObjectURL(blob);
    if (targetWindow && !targetWindow.closed) {
        try {
            targetWindow.location.href = blobUrl;
            setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
            return true;
        } catch (err) {
            // Fallback para nova aba quando não for possível reutilizar a janela atual.
        }
    }
    const win = window.open(blobUrl, "_blank");
    setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
    return !!win;
}

function openLessonReport(node) {
    openNodeReport(node);
}

function openNodeReportById(nodeId, targetWindow = null) {
    const nId = Number(nodeId);
    if (!Number.isFinite(nId)) return false;
    const target = allNodes.find((n) => n.id === nId);
    if (!target) return false;
    return openNodeReport(target, targetWindow);
}

window.openNodeReportById = openNodeReportById;
window.addEventListener("message", (event) => {
    const data = event && event.data;
    if (!data || data.type !== "open-node-report") return;
    const nodeId = Number(data.nodeId);
    if (!Number.isFinite(nodeId)) return;
    const reuseCurrentReport = Boolean(data.reuseCurrentReport);
    const targetWindow =
        reuseCurrentReport && event.source ? event.source : null;
    openNodeReportById(nodeId, targetWindow);
});

/* ═══════════════════════════════════════════════════════════════
           CSV → ENTITY NODES / EDGES
           Model:
 • Each unique  código                → node type "codigo"
 • Each unique  objetos do conhecimento → node type "objeto"
 • Each unique  habilidade (1-4)       → node type "habilidade"
 • Each unique  avaliação (non‑star)   → node type "avaliacao"
           Edges: código ↔ objeto | código ↔ habilidade | código ↔ avaliacao
        ═══════════════════════════════════════════════════════════════ */
function csvToGraph(rows) {
    const norm = (s) => (s || "").trim();
    const hasHttpLink = (s) => /https?:\/\/\S+/i.test(s || "");

    const nodeMap = new Map(); // "type::value" → node object
    const lessonGroupMap = new Map(); // "codigo" → aggregated report data
    const edges = [];
    const edgeSet = new Set();
    let nextId = 0;

    const sampleKeys = Object.keys(rows[0] || {});
    const findCol = (...candidates) => {
        for (const c of candidates) {
            const found = sampleKeys.find(
                (k) => k.trim().toLowerCase() === c.toLowerCase(),
            );
            if (found) return found;
        }
        return null;
    };

    const COL_CODIGO = findCol("código", "codigo");
    const COL_DISC = findCol("disiciplina", "disciplina");
    const COL_OBJETO = findCol("objetos do conhecimento");
    const COL_ANO = findCol("ano", "ano/série");
    const COL_TURMA = findCol("turma");
    const COL_DATA = findCol("data");
    const COL_ESCOLA = findCol("escola");
    const COL_HAB1 = findCol("habilidade 1");
    const COL_HAB2 = findCol("habilidade 2");
    const COL_HAB3 = findCol("habilidade 3");
    const COL_HAB4 = findCol("habilidade 4");
    const COL_HABS = findCol("habilidades");
    const COL_AVAL = findCol("avaliação", "avaliacao");
    const COL_PARECER = findCol("parecer", "pareceres");
    const COL_MATERIAL = findCol("material", "materiais");
    const COL_AVAL_LINK = findCol(
        "link avaliação",
        "link avaliacao",
    );
    const COL_EXPECT = findCol(
        "expectativas",
        "expectativas de aprendizagem",
    );
    const COL_EXPERIENCIA = findCol(
        "experiências",
        "experiencias",
        "experiência",
        "experiencia",
    );
    const COL_ANALISE = findCol("análise", "analise");
    const COL_OBSERVACAO = findCol("observação", "observacao");

    /* get-or-create a typed node */
    const upsert = (type, value, extra = {}) => {
        if (!value) return null;
        const key = `${type}::${value}`;
        if (!nodeMap.has(key)) {
            nodeMap.set(key, {
                id: nextId++,
                type,
                label: value,
                ...extra,
            });
        } else {
            Object.assign(nodeMap.get(key), extra);
        }
        return nodeMap.get(key);
    };

    /* add edge once (undirected dedup) */
    const addEdge = (a, b, type) => {
        if (!a || !b || a.id === b.id) return;
        const key = [
            Math.min(a.id, b.id),
            Math.max(a.id, b.id),
            type,
        ].join("|");
        if (!edgeSet.has(key)) {
            edgeSet.add(key);
            edges.push({ source: a.id, target: b.id, type });
        }
    };

    rows.forEach((row) => {
        const codigo = norm(COL_CODIGO ? row[COL_CODIGO] : "");
        const disc = norm(COL_DISC ? row[COL_DISC] : "");
        const objeto = norm(COL_OBJETO ? row[COL_OBJETO] : "");
        const anoVal = norm(COL_ANO ? row[COL_ANO] : "");
        const turma = norm(COL_TURMA ? row[COL_TURMA] : "");
        const data = norm(COL_DATA ? row[COL_DATA] : "");
        const escola = norm(COL_ESCOLA ? row[COL_ESCOLA] : "");
        const parecer = norm(COL_PARECER ? row[COL_PARECER] : "");
        const material = norm(
            COL_MATERIAL ? row[COL_MATERIAL] : "",
        );
        const avalRaw = norm(COL_AVAL ? row[COL_AVAL] : "");
        const avalLinkRaw = norm(
            COL_AVAL_LINK ? row[COL_AVAL_LINK] : "",
        );
        const avalLink =
            avalLinkRaw || (hasHttpLink(avalRaw) ? avalRaw : "");
        const aval = hasHttpLink(avalRaw) ? "" : avalRaw;
        const expectativa = norm(COL_EXPECT ? row[COL_EXPECT] : "");
        const experiencia = norm(
            COL_EXPERIENCIA ? row[COL_EXPERIENCIA] : "",
        );
        const analise = norm(COL_ANALISE ? row[COL_ANALISE] : "");
        const observacao = norm(
            COL_OBSERVACAO ? row[COL_OBSERVACAO] : "",
        );
        const parecerScore = parseParecerScore(parecer);

        // All habilidade columns
        const habs = [
            norm(COL_HABS ? row[COL_HABS] : ""),
            norm(COL_HAB1 ? row[COL_HAB1] : ""),
            norm(COL_HAB2 ? row[COL_HAB2] : ""),
            norm(COL_HAB3 ? row[COL_HAB3] : ""),
            norm(COL_HAB4 ? row[COL_HAB4] : ""),
        ].filter((h) => h && !/^[☆★\s]+$/.test(h)); // strip star ratings

        // Skip fully empty rows
        if (!codigo && !disc && !turma) return;

        // Date parsing (expected DD/MM)
        let dateObj = null;
        if (data && data.includes("/")) {
            const [d, m] = data.split("/").map(Number);
            if (!isNaN(d) && !isNaN(m)) {
                dateObj = new Date(2026, m - 1, d); // Assume 2026
            }
        }

        /* ── Código node ── */
        const codigoNode = codigo
            ? upsert("codigo", codigo, {
                  disciplina: disc || "Sem Disciplina",
                  turma,
                  data,
                  escola,
                  date: dateObj,
                  material,
                  avalLink,
              })
            : null;

        if (codigoNode) {
            if (disc) codigoNode.disciplina = disc;
            // Guardar as coleções de ano e turma no nó principal para filtragem rápida depois
            if (!codigoNode.anos) codigoNode.anos = new Set();
            if (anoVal) codigoNode.anos.add(anoVal);
            if (!codigoNode.turmas) codigoNode.turmas = new Set();
            if (turma) codigoNode.turmas.add(turma);
        }

        if (codigo) {
            const group = lessonGroupMap.get(codigo) || {
                codigo,
                disciplina: disc || "Sem Disciplina",
                anos: new Set(),
                datas: new Set(),
                turmas: new Set(),
                escolas: new Set(),
                objetos: new Set(),
                habilidades: new Set(),
                avaliacoes: new Set(),
                materiais: new Set(),
                expectativas: new Set(),
                experiencias: new Set(),
                analises: new Set(),
                parecerScores: [],
                rows: [],
            };

            if (disc) group.disciplina = disc;
            if (anoVal) group.anos.add(anoVal);
            if (data) group.datas.add(data);
            if (turma) group.turmas.add(turma);
            if (escola) group.escolas.add(escola);
            if (objeto) group.objetos.add(objeto);
            habs.forEach((h) => group.habilidades.add(h));
            if (aval) group.avaliacoes.add(aval);
            if (avalLink) group.avaliacoes.add(avalLink);
            if (material) group.materiais.add(material);
            if (expectativa) group.expectativas.add(expectativa);
            if (experiencia) group.experiencias.add(experiencia);
            if (analise) group.analises.add(analise);
            if (Number.isFinite(parecerScore))
                group.parecerScores.push(parecerScore);

            group.rows.push({
                ano: anoVal,
                data,
                turma,
                escola,
                objeto,
                habilidades: [...habs],
                parecer,
                parecerScore,
                avaliacao: aval || avalLink,
                material,
                expectativa,
                experiencia,
                analise,
                observacao,
            });

            lessonGroupMap.set(codigo, group);
        }

        /* ── Ano, Turma e Escola nodes ── */
        if (codigoNode && anoVal) {
            const anoNode = upsert("ano", anoVal);
            addEdge(codigoNode, anoNode, "codigo-ano");
        }
        if (codigoNode && turma) {
            const turmaNode = upsert("turma", turma);
            addEdge(codigoNode, turmaNode, "codigo-turma");
        }
        if (codigoNode && escola) {
            const escolaNode = upsert("escola", escola);
            addEdge(codigoNode, escolaNode, "codigo-escola");
        }

        /* ── Objeto do conhecimento ── */
        if (objeto) {
            const objNode = upsert("objeto", objeto);
            addEdge(codigoNode, objNode, "codigo-objeto");
        }

        /* ── Habilidades ── */
        habs.forEach((h) => {
            const habNode = upsert("habilidade", h);
            addEdge(codigoNode, habNode, "codigo-habilidade");
        });

        /* ── Avaliação ── (skip star-only values) */
        if (aval && !/^[☆★\s]+$/.test(aval)) {
            const avalNode = upsert("avaliacao", aval);
            addEdge(codigoNode, avalNode, "codigo-avaliacao");
        }

    });

    lessonGroupMap.forEach((group, codigo) => {
        const codigoNode = nodeMap.get(`codigo::${codigo}`);
        if (!codigoNode) return;
        const reportSummary = {
            codigo: group.codigo,
            disciplina: group.disciplina,
            anos: [...group.anos],
            datas: [...group.datas],
            turmas: [...group.turmas],
            escolas: [...group.escolas],
            objetos: [...group.objetos],
            habilidades: [...group.habilidades],
            avaliacoes: [...group.avaliacoes],
            materiais: [...group.materiais],
            expectativas: [...group.expectativas],
            experiencias: [...group.experiencias],
            analises: [...group.analises],
            parecerScores: [...group.parecerScores],
            rows: group.rows,
        };
        codigoNode.reportSummary = reportSummary;
    });

    return { nodes: Array.from(nodeMap.values()), edges };
}

/* ═══════════════════════════════════════════════════════════════
           CONTROLS AND FILTERS
        ═══════════════════════════════════════════════════════════════ */
function buildFilterBar() {
    const panel = document.getElementById("controls-panel");

    // Popula os selects dropdown
    const anos = [
        ...new Set(
            allNodes
                .filter((n) => n.type === "ano")
                .map((n) => n.label),
        ),
    ].sort();
    const turmas = [
        ...new Set(
            allNodes
                .filter((n) => n.type === "turma")
                .map((n) => n.label),
        ),
    ].sort();
    const escolas = [
        ...new Set(
            allNodes
                .filter((n) => n.type === "escola")
                .map((n) => n.label),
        ),
    ].sort();
    const disciplinas = [
        ...new Set(
            allNodes
                .filter((n) => n.type === "codigo")
                .map((n) => n.disciplina),
        ),
    ]
        .filter(Boolean)
        .sort();

    const selAno = document.getElementById("sel-ano");
    const selTurma = document.getElementById("sel-turma");
    const selEscola = document.getElementById("sel-escola");
    const selDisciplina = document.getElementById("sel-disciplina");
    const selObjeto = document.getElementById("sel-objeto");
    const selHabilidade = document.getElementById("sel-habilidade");
    const selAvaliacao = document.getElementById("sel-avaliacao");

    const objetos = [
        ...new Set(
            allNodes
                .filter((n) => n.type === "objeto")
                .map((n) => n.label),
        ),
    ].sort();
    const habilidades = [
        ...new Set(
            allNodes
                .filter((n) => n.type === "habilidade")
                .map((n) => n.label),
        ),
    ].sort();
    const avaliacoes = [
        ...new Set(
            allNodes
                .filter((n) => n.type === "avaliacao")
                .map((n) => n.label),
        ),
    ].sort();

    selAno.innerHTML =
        '<option value="">todos os anos</option>' +
        anos
            .map((a) => `<option value="${a}">${a}</option>`)
            .join("");
    selTurma.innerHTML =
        '<option value="">todas as turmas</option>' +
        turmas
            .map((t) => `<option value="${t}">${t}</option>`)
            .join("");
    selEscola.innerHTML =
        '<option value="">todas as escolas</option>' +
        escolas
            .map((e) => `<option value="${e}">${e}</option>`)
            .join("");
    selDisciplina.innerHTML =
        '<option value="">todas as disciplinas</option>' +
        disciplinas
            .map((d) => `<option value="${d}">${d}</option>`)
            .join("");
    selObjeto.innerHTML =
        '<option value="">todos os objetos</option>' +
        objetos
            .map((o) => `<option value="${o}">${o}</option>`)
            .join("");
    selHabilidade.innerHTML =
        '<option value="">todas as habilidades</option>' +
        habilidades
            .map((h) => `<option value="${h}">${h}</option>`)
            .join("");
    selAvaliacao.innerHTML =
        '<option value="">todas as avaliações</option>' +
        avaliacoes
            .map((o) => `<option value="${o}">${o}</option>`)
            .join("");

    // Restaura
    selAno.value = activeFilters.ano;
    selTurma.value = activeFilters.turma;
    selEscola.value = activeFilters.escola;
    selDisciplina.value = activeFilters.disciplina;
    selObjeto.value = activeFilters.objeto;
    selHabilidade.value = activeFilters.habilidade;
    selAvaliacao.value = activeFilters.avaliacao;

    const updateSelects = () => {
        activeFilters.ano = selAno.value;
        activeFilters.turma = selTurma.value;
        activeFilters.escola = selEscola.value;
        activeFilters.disciplina = selDisciplina.value;
        activeFilters.objeto = selObjeto.value;
        activeFilters.habilidade = selHabilidade.value;
        activeFilters.avaliacao = selAvaliacao.value;
        applyFilter();
    };

    selAno.onchange = updateSelects;
    selTurma.onchange = updateSelects;
    selEscola.onchange = updateSelects;
    selDisciplina.onchange = updateSelects;
    selObjeto.onchange = updateSelects;
    selHabilidade.onchange = updateSelects;
    selAvaliacao.onchange = updateSelects;

    panel.style.display = "block";

    const toggleLabelsBtn =
        document.getElementById("toggle-labels");
    if (toggleLabelsBtn) {
        toggleLabelsBtn.checked = showLabels;
        toggleLabelsBtn.onchange = (e) => {
            showLabels = e.target.checked;
            if (graphInstance) graphInstance.nodeRelSize(4.0001);
            if (graphInstance) graphInstance.nodeRelSize(4);
        };
    }
}

/* ═══════════════════════════════════════════════════════════════
           LEGEND — node types + discipline colours
        ═══════════════════════════════════════════════════════════════ */
function buildLegend() {
    const container = document.getElementById("legend-items");
    if (!container) return;
    container.innerHTML = "";

    /* ── Node type section ── */
    const typeHeader = document.createElement("div");
    typeHeader.className = "legend-section-title";
    typeHeader.textContent = "Tipos de nós";
    container.appendChild(typeHeader);

    const typeColors = {
        codigo: null,
        ano: "#f77216",
        turma: "#f59e0b",
        escola: "#f31d9a",
        objeto: "#00a53e",
        habilidade: "#f97316",
        avaliacao: "#a855f7",
    };
    const typeDisplayNames = {
        // Display names for node types
        codigo: "Aulas",
        ano: "Anos / Séries",
        turma: "Turmas",
        escola: "Escolas",
        objeto: "Objetos do Conhecimento",
        habilidade: "Habilidades",
        avaliacao: "Avaliações",
    };

    // Order alphabetically by display name
    const sortedTypes = Object.entries(typeDisplayNames).sort(
        (a, b) => a[1].localeCompare(b[1]),
    );

    sortedTypes.forEach(([type, label]) => {
        const color =
            type === "codigo" ? "#8b8b8b" : typeColors[type];
        const item = document.createElement("div");
        item.className = "legend-item";
        if (!visibleTypes.has(type)) item.classList.add("hidden");

        item.innerHTML = `<span class="legend-dot" style="background:${color}"></span><span>${label}</span>`;

        item.onclick = () => {
            if (visibleTypes.has(type)) visibleTypes.delete(type);
            else visibleTypes.add(type);
            applyFilter();
            buildLegend(); // refresh legend visual state
        };

        container.appendChild(item);
    });

    /* ── Discipline section ── */
    if (Object.keys(disciplinaColors).length) {
        const discHeader = document.createElement("div");
        discHeader.className = "legend-section-title";
        discHeader.textContent = "Disciplinas";
        container.appendChild(discHeader);

        Object.entries(disciplinaColors).forEach(
            ([disc, color]) => {
                const item = document.createElement("div");
                item.className = "legend-item";
                if (!visibleDisciplines.has(disc))
                    item.classList.add("hidden");

                item.innerHTML = `<span class="legend-dot" style="background:${color}"></span><span>${disc}</span>`;

                item.onclick = () => {
                    if (visibleDisciplines.has(disc))
                        visibleDisciplines.delete(disc);
                    else visibleDisciplines.add(disc);
                    applyFilter();
                    buildLegend();
                };

                container.appendChild(item);
            },
        );
    }

    const legend = document.getElementById("legend");
    if (isMobileViewport()) {
        legend.style.display =
            mobilePanelOpen === "legend" ? "block" : "none";
    } else {
        legend.style.display = "block";
    }
}

/* ═══════════════════════════════════════════════════════════════
           APPLY FILTER
           • "todos"     → show all nodes
           • turma "82"  → show código nodes for that turma + all their
               directly connected objeto/habilidade/avaliacao nodes
        ═══════════════════════════════════════════════════════════════ */
function applyFilter() {
    if (!graphInstance) return;

    // 1. Filter by specific entity selections
    let allowedNodeIds = null;

    const isAnyActiveFilter =
        activeFilters.ano ||
        activeFilters.turma ||
        activeFilters.escola ||
        activeFilters.disciplina ||
        activeFilters.objeto ||
        activeFilters.habilidade ||
        activeFilters.avaliacao ||
        activeFilters.dateStart ||
        activeFilters.dateEnd;
    const isAnyDiscHidden =
        Object.keys(disciplinaColors).length > 0 &&
        visibleDisciplines.size <
            Object.keys(disciplinaColors).length;

    if (isAnyActiveFilter || isAnyDiscHidden) {
        // Find all 'codigo' nodes that match the criteria
        let matchingCodigoNodes = allNodes.filter((n) => {
            if (n.type !== "codigo") return false;

            // Filter by discipline visibility from Legend
            if (
                visibleDisciplines &&
                !visibleDisciplines.has(n.disciplina)
            )
                return false;

            // Filter by Date Range
            if (
                activeFilters.dateStart &&
                n.date &&
                n.date < activeFilters.dateStart
            )
                return false;
            if (
                activeFilters.dateEnd &&
                n.date &&
                n.date > activeFilters.dateEnd
            )
                return false;

            let match = true;
            if (
                activeFilters.ano &&
                (!n.anos || !n.anos.has(activeFilters.ano))
            )
                match = false;
            if (
                activeFilters.turma &&
                (!n.turmas || !n.turmas.has(activeFilters.turma))
            )
                match = false;
            if (
                activeFilters.escola &&
                n.escola !== activeFilters.escola
            )
                match = false;
            if (
                activeFilters.disciplina &&
                n.disciplina !== activeFilters.disciplina
            )
                match = false;

            if (
                match &&
                (activeFilters.objeto ||
                    activeFilters.habilidade ||
                    activeFilters.avaliacao)
            ) {
                const connections = allEdges.filter(
                    (e) =>
                        (e.source?.id ?? e.source) === n.id ||
                        (e.target?.id ?? e.target) === n.id,
                );
                const connectedNodes = connections
                    .map((e) => {
                        const otherId =
                            (e.source?.id ?? e.source) === n.id
                                ? (e.target?.id ?? e.target)
                                : (e.source?.id ?? e.source);
                        return allNodes.find(
                            (n2) => n2.id === otherId,
                        );
                    })
                    .filter(Boolean);

                if (
                    activeFilters.objeto &&
                    !connectedNodes.some(
                        (cn) =>
                            cn.type === "objeto" &&
                            cn.label === activeFilters.objeto,
                    )
                )
                    match = false;
                if (
                    activeFilters.habilidade &&
                    !connectedNodes.some(
                        (cn) =>
                            cn.type === "habilidade" &&
                            cn.label === activeFilters.habilidade,
                    )
                )
                    match = false;
                if (
                    activeFilters.avaliacao &&
                    !connectedNodes.some(
                        (cn) =>
                            cn.type === "avaliacao" &&
                            cn.label === activeFilters.avaliacao,
                    )
                )
                    match = false;
            }

            return match;
        });

        const initialIds = new Set(
            matchingCodigoNodes.map((n) => n.id),
        );
        allowedNodeIds = new Set(initialIds);

        // Add neighbors of those specific codigo nodes
        allEdges.forEach((e) => {
            const src = e.source?.id ?? e.source;
            const tgt = e.target?.id ?? e.target;
            if (initialIds.has(src)) allowedNodeIds.add(tgt);
            if (initialIds.has(tgt)) allowedNodeIds.add(src);
        });
    }

    // 2. Filter by node type visibility
    const finalNodes = allNodes.filter((n) => {
        if (!visibleTypes.has(n.type)) return false;
        if (allowedNodeIds && !allowedNodeIds.has(n.id))
            return false;
        return true;
    });

    const finalIds = new Set(finalNodes.map((n) => n.id));

    const finalEdges = allEdges.filter((e) => {
        const src = e.source?.id ?? e.source;
        const tgt = e.target?.id ?? e.target;
        return finalIds.has(src) && finalIds.has(tgt);
    });

    graphInstance.graphData({
        nodes: finalNodes,
        links: finalEdges,
    });
    updateStats(finalNodes, finalEdges);
}

/* ═══════════════════════════════════════════════════════════════
           DRAW NODE — shapes by type
        ═══════════════════════════════════════════════════════════════ */
function drawNode(node, ctx, globalScale) {
    let color = getNodeColor(node);
    const cfg = TYPE_CFG[node.type] || TYPE_CFG.codigo;
    const r = cfg.baseR + (node.__deg || 0) * 0.5;
    const { x, y } = node;

    // Fading logic
    let isFocused = true;
    if (
        directNeighborIds !== null &&
        !directNeighborIds.has(node.id)
    ) {
        isFocused = false;
        ctx.globalAlpha = 0.0; // 7% opacity for indirect nodes
    } else {
        ctx.globalAlpha = 1.0;
    }

    ctx.shadowColor = color;
    ctx.shadowBlur = isFocused ? 0 : 0;

    ctx.fillStyle = color;
    ctx.beginPath();

    switch (node.type) {
        case "codigo":
        case "ano":
        case "turma":
        case "escola":
            // Circle
            ctx.arc(x, y, r, 0, 2 * Math.PI);
            break;
        case "parecer":
            // Star ☆
            let spikes = 5;
            let outerRadius = r;
            let innerRadius = r / 2;
            let rot = (Math.PI / 2) * 3;
            let xt = x;
            let yt = y;
            let step = Math.PI / spikes;
            ctx.moveTo(x, y - outerRadius);
            for (let i = 0; i < spikes; i++) {
                xt = x + Math.cos(rot) * outerRadius;
                yt = y + Math.sin(rot) * outerRadius;
                ctx.lineTo(xt, yt);
                rot += step;
                xt = x + Math.cos(rot) * innerRadius;
                yt = y + Math.sin(rot) * innerRadius;
                ctx.lineTo(xt, yt);
                rot += step;
            }
            ctx.lineTo(x, y - outerRadius);
            ctx.closePath();
            break;
        case "objeto":
            // Diamond ◆
            ctx.moveTo(x, y - r);
            ctx.lineTo(x + r, y);
            ctx.lineTo(x, y + r);
            ctx.lineTo(x - r, y);
            ctx.closePath();
            break;

        case "habilidade":
            // Triangle ▲
            ctx.moveTo(x, y - r);
            ctx.lineTo(x + r * 0.9, y + r * 0.6);
            ctx.lineTo(x - r * 0.9, y + r * 0.6);
            ctx.closePath();
            break;

        case "avaliacao":
            // Square ■
            ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
            break;

        default:
            ctx.arc(x, y, r, 0, 2 * Math.PI);
    }

    ctx.fill();
    ctx.shadowBlur = 0;

    // Label on zoom (visível quando mais longe se estiver focado)
    const labelVisible =
        showLabels &&
        (globalScale >= 0.4 ||
            (directNeighborIds && directNeighborIds.has(node.id)));
    if (labelVisible) {
        const maxLen = 30;
        let lbl = (node.label || "").toLowerCase();
        lbl =
            lbl.length > maxLen ? lbl.slice(0, maxLen) + "…" : lbl;
        ctx.font = `${Math.max(10 / globalScale, 2.5)}px 'Manrope', sans-serif`;
        ctx.fillStyle =
            currentTheme === "dark" ? "#e2e8f0" : "#0f172a";
        ctx.textAlign = "center";
        ctx.globalAlpha = isFocused ? 1.0 : 0.3; // labels of faded nodes also faded
        ctx.fillText(lbl, x, y + r + 2 + 7 / globalScale);
    }
    ctx.globalAlpha = 1.0; // reset
}

/* ═══════════════════════════════════════════════════════════════
           RENDER GRAPH
        ═══════════════════════════════════════════════════════════════ */
function renderGraph(nodes, edges) {
    allNodes = nodes;
    allEdges = edges;

    document.getElementById("empty-state").style.display = "none";
    document.getElementById("stats").style.display = "flex";

    // Auto-hide header controls after first load
    const hControls = document.getElementById("header-controls");
    const hToggle = document.getElementById("toggle-header");
    if (hControls && hToggle) {
        hControls.style.display = "none";
        hToggle.checked = false;
    }

    // Discipline palette (only from codigo nodes)
    const disciplines = [
        ...new Set(
            nodes
                .filter((n) => n.type === "codigo")
                .map((n) => n.disciplina)
                .filter(Boolean),
        ),
    ];
    // disciplinaColors = generatePalette(disciplines);
    visibleDisciplines = new Set(disciplines);

    buildLegend();
    buildFilterBar();
    closeMobilePanels();

    // Degree pre-calc for sizing
    nodes.forEach((n) => {
        n.__deg = edges.filter(
            (e) =>
                (e.source?.id ?? e.source) === n.id ||
                (e.target?.id ?? e.target) === n.id,
        ).length;
    });

    const container = document.getElementById("graph-container");

    // Destroy previous instance
    if (graphInstance) {
        graphInstance._destructor && graphInstance._destructor();
        container.innerHTML = "";
        const es = document.createElement("div");
        es.id = "empty-state";
        es.style.display = "none";
        es.innerHTML = getEmptyStateMarkup();
        container.appendChild(es);
    }

    graphInstance = ForceGraph()(container)
        .width(container.offsetWidth)
        .height(container.offsetHeight)
        .backgroundColor(
            getComputedStyle(document.body)
                .getPropertyValue("--bg")
                .trim(),
        )
        .nodeId("id")
        .nodeLabel((n) => `[${n.type}] ${n.label}`.toLowerCase())
        .nodeCanvasObject((node, ctx, gs) =>
            drawNode(node, ctx, gs),
        )
        .nodeCanvasObjectMode(() => "replace")
        .linkColor((link) => {
            let baseColor =
                link.type === "codigo-objeto"
                    ? "#06b6d4"
                    : link.type === "codigo-habilidade"
                      ? "#f97316"
                      : link.type === "codigo-avaliacao"
                        ? "#a855f7"
                        : link.type === "codigo-ano"
                          ? "#eab308"
                      : link.type === "codigo-turma"
                            ? "#f59e0b"
                            : link.type === "codigo-escola"
                              ? "#ec4899"
                                : "#5b7cf6";

            let srcId = link.source?.id ?? link.source;
            let tgtId = link.target?.id ?? link.target;
            let isDirect =
                directNeighborIds === null ||
                (directNeighborIds.has(srcId) &&
                    directNeighborIds.has(tgtId));
            return isDirect ? baseColor + "88" : baseColor + "12"; // 12 is approx 7% opacity in hex
        })
        .linkWidth((link) =>
            link.type === "codigo-habilidade"
                ? 1.2
                : link.type === "codigo-objeto"
                  ? 1.5
                  : link.type === "codigo-avaliacao"
                    ? 1.0
                    : 1,
        )
        .linkDirectionalParticles(0)
        .d3Force("charge", d3.forceManyBody().strength(-200))
        .d3Force(
            "link",
            d3
                .forceLink()
                .id((n) => n.id)
                .distance(90),
        )
        .d3Force("collision", d3.forceCollide(20))
        .onEngineTick(() => {
            if (activeInfoNode) updateInfoPanelPosition();
        })
        .onZoom(() => {
            if (activeInfoNode) updateInfoPanelPosition();
        })
        .onNodeHover((node) => {
            container.style.cursor = node ? "pointer" : "default";
        })
        .onNodeClick((node) => {
            if (!node) return;
            showInfoPanel(node);

            // Logic for 1st degree highlight
            if (
                directNeighborIds &&
                directNeighborIds.has(node.id) &&
                directNeighborIds.size ===
                    (node.__neighbors?.length || 0) + 1
            ) {
                // Toggle off if clicking the same node again? Maybe not, keep it focused.
            }

            const neighbors = new Set();
            neighbors.add(node.id);
            allEdges.forEach((link) => {
                const s = link.source.id ?? link.source;
                const t = link.target.id ?? link.target;
                if (s === node.id) neighbors.add(t);
                if (t === node.id) neighbors.add(s);
            });
            directNeighborIds = neighbors;

            // Trigger re-render
            graphInstance.nodeRelSize(4.0001); // hack to force refresh nodeCanvasObject
            graphInstance.nodeRelSize(4);
        })
        .onBackgroundClick(() => {
            document.getElementById("info-panel").style.display =
                "none";
            activeInfoNode = null;
            directNeighborIds = null;
            graphInstance.nodeRelSize(4.0001);
            graphInstance.nodeRelSize(4);
        });

    graphInstance.graphData({ nodes, links: edges });
    updateStats(nodes, edges);
}

/* ═══════════════════════════════════════════════════════════════
           INFO PANEL — details on click
        ═══════════════════════════════════════════════════════════════ */
const linkTitleCache = new Map();

function normalizeResolvedTitle(rawTitle) {
    if (!rawTitle) return "";
    let title = rawTitle.trim();
    title = title
        .replace(
            /\s*[-|]\s*Google\s+(Docs|Drive|Sheets|Slides|Forms)\s*$/i,
            "",
        )
        .replace(/\s*[-|]\s*Google\s+Workspace\s*$/i, "")
        .trim();

    // Generic or permission-related titles are not useful as file names.
    if (
        /^(page not found|página não encontrada|acesso negado|access denied|request edit access|sign in)$/i.test(
            title,
        )
    ) {
        return "";
    }
    return title;
}

function extractTitleFromSource(text) {
    if (!text) return "";

    // r.jina.ai plain-text format: "Title: ...".
    const jinaTitle = text.match(/^Title:\s*(.+)$/im);
    if (jinaTitle && jinaTitle[1]) {
        const normalized = normalizeResolvedTitle(jinaTitle[1]);
        if (normalized) return normalized;
    }

    // HTML source (allorigins raw response).
    try {
        const doc = new DOMParser().parseFromString(
            text,
            "text/html",
        );
        const og =
            doc
                .querySelector('meta[property="og:title"]')
                ?.getAttribute("content") || "";
        const titleTag =
            doc.querySelector("title")?.textContent || "";
        const normalizedOg = normalizeResolvedTitle(og);
        if (normalizedOg) return normalizedOg;
        const normalizedTitle = normalizeResolvedTitle(titleTag);
        if (normalizedTitle) return normalizedTitle;
    } catch (e) {
        // Ignore parse errors and keep fallback behavior.
    }

    return "";
}

async function fetchLinkTitle(href) {
    if (!href) return "";
    if (linkTitleCache.has(href)) {
        return await linkTitleCache.get(href);
    }

    const request = (async () => {
        const encodedHref = encodeURIComponent(href);
        const endpoints = [
            `https://api.allorigins.win/raw?url=${encodedHref}`,
            `https://r.jina.ai/http://${href}`,
        ];

        for (const endpoint of endpoints) {
            try {
                const res = await fetch(endpoint);
                if (!res.ok) continue;
                const text = await res.text();
                const title = extractTitleFromSource(text);
                if (title) return title;
            } catch (e) {
                // Try next endpoint.
            }
        }
        return "";
    })();

    linkTitleCache.set(href, request);
    const resolved = await request;
    linkTitleCache.set(href, resolved);
    return resolved;
}

async function resolvePendingLinkTitles(container) {
    if (!container) return;
    const pendingLinks = container.querySelectorAll(
        'a.info-link[data-resolve-title="1"]',
    );
    for (const anchor of pendingLinks) {
        const href =
            anchor.getAttribute("href") ||
            anchor.getAttribute("data-href") ||
            "";
        if (!href) continue;
        const resolvedTitle = await fetchLinkTitle(href);
        if (!resolvedTitle) continue;
        if (!document.body.contains(anchor)) continue;
        anchor.textContent = resolvedTitle;
        anchor.removeAttribute("data-resolve-title");
        anchor.removeAttribute("data-href");
    }
}

function formatLink(url) {
    const escapeHtml = (s) =>
        String(s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    const safeDecode = (s) => {
        try {
            return decodeURIComponent(s);
        } catch {
            return s;
        }
    };
    const normalizeHref = (candidate) => {
        if (!candidate) return "";
        const cleaned = candidate
            .trim()
            .replace(/^<|>$/g, "")
            .replace(/[),.;]+$/g, "");
        if (/^https?:\/\//i.test(cleaned)) return cleaned;
        if (
            /^(www\.|drive\.google\.com\/|docs\.google\.com\/)/i.test(
                cleaned,
            )
        ) {
            return `https://${cleaned}`;
        }
        return "";
    };
    const extractHrefFromText = (text) => {
        const m = text.match(
            /(https?:\/\/[^\s|,;]+|(?:www\.|drive\.google\.com\/|docs\.google\.com\/)[^\s|,;]+)/i,
        );
        return m ? m[1] : "";
    };

    const raw = (url || "").trim();
    if (!raw) return "—";

    let href = "";
    let label = "";

    // Markdown-like links: [texto](url)
    const markdownMatch = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (markdownMatch) {
        label = markdownMatch[1].trim();
        href = normalizeHref(markdownMatch[2]);
    }

    // "texto | url" or "url | texto"
    if (!href) {
        const splitByPipes = raw
            .split("|")
            .map((s) => s.trim())
            .filter(Boolean);
        if (splitByPipes.length === 2) {
            const leftHref = normalizeHref(splitByPipes[0]);
            const rightHref = normalizeHref(splitByPipes[1]);
            if (leftHref) {
                href = leftHref;
                label = splitByPipes[1];
            } else if (rightHref) {
                href = rightHref;
                label = splitByPipes[0];
            }
        }
    }

    // Plain URL or URL embedded in text
    if (!href) {
        const extracted = extractHrefFromText(raw);
        href = normalizeHref(extracted || raw);
        if (href && extracted && extracted !== raw) {
            label = raw
                .replace(extracted, "")
                .replace(/^[\s|:;,-]+|[\s|:;,-]+$/g, "")
                .trim();
        }
    }

    if (!href) {
        return escapeHtml(raw);
    }

    try {
        const parsed = new URL(href);
        let needsRemoteTitle = false;
        if (!label) {
            const qsName =
                parsed.searchParams.get("filename") ||
                parsed.searchParams.get("file") ||
                parsed.searchParams.get("name") ||
                parsed.searchParams.get("title") ||
                "";
            if (qsName) {
                label = qsName;
            } else {
                const segments = parsed.pathname
                    .split("/")
                    .map((s) => s.trim())
                    .filter(Boolean);
                const ignored = new Set([
                    "d",
                    "u",
                    "file",
                    "folders",
                    "document",
                    "spreadsheets",
                    "presentation",
                    "forms",
                    "edit",
                    "view",
                    "copy",
                    "preview",
                    "open",
                ]);
                const candidate = [...segments]
                    .reverse()
                    .map((s) => safeDecode(s))
                    .find(
                        (s) =>
                            !ignored.has(s.toLowerCase()) &&
                            s.length > 2 &&
                            !/^[a-z0-9_-]{20,}$/i.test(s),
                    );

                if (candidate) {
                    label = candidate;
                }
            }
        }
        if (!label) {
            needsRemoteTitle = true;
            label =
                parsed.hostname.includes("docs.google.com") ||
                parsed.hostname.includes("drive.google.com")
                    ? "Arquivo sem nome"
                    : "Abrir arquivo";
        }

        const resolveAttrs = needsRemoteTitle
            ? ` data-resolve-title="1" data-href="${escapeHtml(href)}"`
            : "";
        return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="info-link"${resolveAttrs} onclick="const w=window.open(this.href,'_blank','noopener,noreferrer'); if(!w){ location.href=this.href; } return false;">${escapeHtml(safeDecode(label))}</a>`;
    } catch (e) {
        return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="info-link" onclick="const w=window.open(this.href,'_blank','noopener,noreferrer'); if(!w){ location.href=this.href; } return false;">Abrir arquivo</a>`;
    }
}

function nodeRefId(ref) {
    return ref && typeof ref === "object" ? ref.id : ref;
}

function normalizePanelValue(value) {
    return String(value || "").trim();
}

function mergePanelValues(targetSet, values) {
    (values || []).forEach((v) => {
        const normalized = normalizePanelValue(v);
        if (normalized) targetSet.add(normalized);
    });
}

function collectConnectedCodigoNodes(node) {
    if (!node) return [];
    if (node.type === "codigo") return [node];

    const nodeById = new Map(allNodes.map((n) => [n.id, n]));
    const related = [];
    const seen = new Set();

    allEdges.forEach((e) => {
        const src = nodeRefId(e.source);
        const tgt = nodeRefId(e.target);
        let otherId = null;
        if (src === node.id) otherId = tgt;
        if (tgt === node.id) otherId = src;
        if (otherId === null || seen.has(otherId)) return;
        const other = nodeById.get(otherId);
        if (!other || other.type !== "codigo") return;
        seen.add(otherId);
        related.push(other);
    });

    return related;
}

function collectNodeContext(node) {
    const codigoNodes = collectConnectedCodigoNodes(node);
    const context = {
        codigos: new Set(),
        disciplinas: new Set(),
        anos: new Set(),
        turmas: new Set(),
        datas: new Set(),
        escolas: new Set(),
        objetos: new Set(),
        habilidades: new Set(),
        materiais: new Set(),
        avaliacoes: new Set(),
        expectativas: new Set(),
        experiencias: new Set(),
        analises: new Set(),
        parecerScores: [],
    };

    codigoNodes.forEach((c) => {
        mergePanelValues(context.codigos, [c.label]);
        mergePanelValues(context.disciplinas, [c.disciplina]);
        mergePanelValues(
            context.anos,
            c.anos instanceof Set ? [...c.anos] : [c.ano],
        );
        mergePanelValues(
            context.turmas,
            c.turmas instanceof Set ? [...c.turmas] : [c.turma],
        );
        mergePanelValues(context.datas, [c.data]);
        mergePanelValues(context.escolas, [c.escola]);
        mergePanelValues(context.materiais, [c.material]);
        mergePanelValues(context.avaliacoes, [c.avalLink]);

        const summary = c.reportSummary || {};
        mergePanelValues(context.anos, summary.anos);
        mergePanelValues(context.turmas, summary.turmas);
        mergePanelValues(context.datas, summary.datas);
        mergePanelValues(context.escolas, summary.escolas);
        mergePanelValues(context.objetos, summary.objetos);
        mergePanelValues(context.habilidades, summary.habilidades);
        mergePanelValues(context.avaliacoes, summary.avaliacoes);
        mergePanelValues(context.materiais, summary.materiais);
        mergePanelValues(
            context.expectativas,
            summary.expectativas,
        );
        mergePanelValues(
            context.experiencias,
            summary.experiencias,
        );
        mergePanelValues(context.analises, summary.analises);
        (summary.parecerScores || []).forEach((score) => {
            if (Number.isFinite(score))
                context.parecerScores.push(score);
        });
    });

    // Ensure the clicked node category is represented even with sparse data.
    if (node.type === "ano")
        mergePanelValues(context.anos, [node.label]);
    if (node.type === "turma")
        mergePanelValues(context.turmas, [node.label]);
    if (node.type === "escola")
        mergePanelValues(context.escolas, [node.label]);
    if (node.type === "objeto")
        mergePanelValues(context.objetos, [node.label]);
    if (node.type === "habilidade")
        mergePanelValues(context.habilidades, [node.label]);
    if (node.type === "avaliacao")
        mergePanelValues(context.avaliacoes, [node.label]);
    if (node.type === "parecer") {
        const score = parseParecerScore(node.label);
        if (Number.isFinite(score))
            context.parecerScores.push(score);
    }

    return { ...context, codigoNodes };
}

function formatPanelTextList(values, limit = 6, dateOrder = false) {
    const arr = [...(values || [])]
        .map((v) => normalizePanelValue(v))
        .filter(Boolean);
    if (!arr.length) return "—";
    const sorted = dateOrder
        ? arr.sort(sortDateLikeDdMm)
        : arr.sort((a, b) => a.localeCompare(b, "pt-BR"));
    if (sorted.length <= limit) return sorted.join(" · ");
    return `${sorted.slice(0, limit).join(" · ")} +${sorted.length - limit}`;
}

function formatPanelHtmlList(
    values,
    formatter = (v) => escapeHtmlText(v),
    limit = 4,
) {
    const arr = [...(values || [])]
        .map((v) => normalizePanelValue(v))
        .filter(Boolean);
    if (!arr.length) return "—";
    const sorted = arr.sort((a, b) => a.localeCompare(b, "pt-BR"));
    const shown = sorted
        .slice(0, limit)
        .map((v) => formatter(v))
        .join(" · ");
    if (sorted.length <= limit) return shown;
    return `${shown} · +${sorted.length - limit}`;
}

function updateInfoPanelPosition(force = false) {
    if (!force && isInfoPanelManual) return;
    if (!graphInstance || !activeInfoNode) return;
    if (
        !Number.isFinite(activeInfoNode.x) ||
        !Number.isFinite(activeInfoNode.y)
    )
        return;

    const panel = document.getElementById("info-panel");
    if (!panel || panel.style.display === "none") return;

    const container = document.getElementById("graph-container");
    if (!container) return;

    const graphPoint = graphInstance.graph2ScreenCoords(
        activeInfoNode.x,
        activeInfoNode.y,
    );
    if (
        !graphPoint ||
        !Number.isFinite(graphPoint.x) ||
        !Number.isFinite(graphPoint.y)
    )
        return;

    const rect = container.getBoundingClientRect();
    const nodeScreenX = rect.left + graphPoint.x;
    const nodeScreenY = rect.top + graphPoint.y;
    const nodeCfg =
        TYPE_CFG[activeInfoNode.type] || TYPE_CFG.codigo;
    const nodeRadius = nodeCfg.baseR || 8;
    const offsetX = nodeRadius + 12;
    const offsetY = nodeRadius + 12;
    const panelWidth = panel.offsetWidth || 300;
    const panelHeight = panel.offsetHeight || 180;
    const margin = 8;

    let left = nodeScreenX + offsetX;
    let top = nodeScreenY - panelHeight - offsetY;

    if (left + panelWidth > window.innerWidth - margin) {
        left = nodeScreenX - panelWidth - offsetX;
    }
    if (left < margin) left = margin;
    if (top < margin) top = nodeScreenY + offsetY;
    if (top + panelHeight > window.innerHeight - margin) {
        top = window.innerHeight - panelHeight - margin;
    }
    if (top < margin) top = margin;

    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(top)}px`;
    panel.style.right = "auto";
}

function initInfoPanelDrag() {
    const panel = document.getElementById("info-panel");
    const title = document.getElementById("ip-title");
    if (!panel || !title) return;

    const clamp = (value, min, max) =>
        Math.min(Math.max(value, min), max);
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;
    let pointerId = null;

    const endDrag = () => {
        dragging = false;
        if (pointerId !== null) {
            try {
                panel.releasePointerCapture(pointerId);
            } catch (_) {}
        }
        pointerId = null;
    };

    title.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        if (panel.style.display === "none") return;

        const rect = panel.getBoundingClientRect();
        dragging = true;
        pointerId = e.pointerId;
        offsetX = e.clientX - rect.left;
        offsetY = e.clientY - rect.top;
        isInfoPanelManual = true;
        panel.style.right = "auto";
        panel.style.top = `${Math.round(rect.top)}px`;
        panel.style.left = `${Math.round(rect.left)}px`;

        try {
            panel.setPointerCapture(pointerId);
        } catch (_) {}
        e.preventDefault();
    });

    panel.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const panelRect = panel.getBoundingClientRect();
        const margin = 8;
        const nextLeft = clamp(
            e.clientX - offsetX,
            margin,
            window.innerWidth - panelRect.width - margin,
        );
        const nextTop = clamp(
            e.clientY - offsetY,
            margin,
            window.innerHeight - panelRect.height - margin,
        );
        panel.style.left = `${Math.round(nextLeft)}px`;
        panel.style.top = `${Math.round(nextTop)}px`;
    });

    panel.addEventListener("pointerup", endDrag);
    panel.addEventListener("pointercancel", endDrag);
}

function trackInfoPanel() {
    if (isTrackingInfoPanel) return;
    isTrackingInfoPanel = true;

    const frame = () => {
        const panel = document.getElementById("info-panel");
        if (
            !panel ||
            panel.style.display === "none" ||
            !activeInfoNode
        ) {
            isTrackingInfoPanel = false;
            return;
        }
        if (isInfoPanelManual) {
            isTrackingInfoPanel = false;
            return;
        }
        updateInfoPanelPosition();
        requestAnimationFrame(frame);
    };

    requestAnimationFrame(frame);
}

function showInfoPanel(node) {
    const panel = document.getElementById("info-panel");
    const color = getNodeColor(node);
    const cfg = TYPE_CFG[node.type] || {};
    const context = collectNodeContext(node);

    // Clear old dynamic rows
    const dynamicRows = panel.querySelectorAll(".dynamic-row");
    dynamicRows.forEach((r) => r.remove());

    document.getElementById("ip-title").innerHTML =
        `<span class="node-color" style="background:${color}"></span>${node.label}`;

    const addDynamicRow = (key, value, html = false) => {
        const normalized = normalizePanelValue(value);
        if (!normalized || normalized === "—") return;
        const row = document.createElement("div");
        row.className = "row dynamic-row";
        if (html) {
            row.innerHTML = `<span class="key">${escapeHtmlText(key)}</span><span class="val">${value}</span>`;
        } else {
            const keyEl = document.createElement("span");
            keyEl.className = "key";
            keyEl.textContent = key;
            const valEl = document.createElement("span");
            valEl.className = "val";
            valEl.textContent = normalized;
            row.appendChild(keyEl);
            row.appendChild(valEl);
        }
        panel.insertBefore(row, document.getElementById("ip-conn"));
    };

    const codigoCount = context.codigoNodes.length;
    const mediaParecer = context.parecerScores.length
        ? context.parecerScores.reduce((acc, n) => acc + n, 0) /
          context.parecerScores.length
        : null;
    const mediaParecerTxt =
        mediaParecer === null
            ? "—"
            : `${formatScoreStars(mediaParecer)} (${mediaParecer.toFixed(2).replace(".", ",")}/5)`;

    // Fill fixed fields with connected context for every node type.
    document.getElementById("ip-cod").textContent =
        node.type === "codigo"
            ? node.label
            : `${cfg.label || node.type}${codigoCount ? ` · ${codigoCount} aula(s)` : ""}`;
    document.getElementById("ip-disc").textContent =
        formatPanelTextList(context.disciplinas, 4);
    document.getElementById("ip-ano").textContent =
        formatPanelTextList(context.anos, 6);
    document.getElementById("ip-turma").textContent =
        formatPanelTextList(context.turmas, 6);
    document.getElementById("ip-data").textContent =
        formatPanelTextList(context.datas, 6, true);
    document.getElementById("ip-escola").textContent =
        formatPanelTextList(context.escolas, 4);
    document.getElementById("ip-material").innerHTML =
        formatPanelHtmlList(context.materiais, formatLink, 3);
    document.getElementById("ip-tema").textContent =
        formatPanelTextList(context.objetos, 4);
    document.getElementById("ip-habs").textContent =
        formatPanelTextList(context.habilidades, 4);

    addDynamicRow(
        "avaliações",
        formatPanelHtmlList(context.avaliacoes, formatLink, 3),
        true,
    );
    addDynamicRow(
        "expectativas",
        formatPanelTextList(context.expectativas, 4),
    );
    addDynamicRow(
        "experiências",
        formatPanelTextList(context.experiencias, 4),
    );
    addDynamicRow(
        "análises",
        formatPanelTextList(context.analises, 3),
    );
    addDynamicRow("parecer médio", mediaParecerTxt);
    if (node.type !== "codigo") {
        addDynamicRow(
            "aulas",
            formatPanelTextList(context.codigos, 4),
        );
    }
    const reportRow = document.createElement("div");
    reportRow.className = "row dynamic-row";
    reportRow.innerHTML = `<span class="key">Relatório</span><span class="val"><button type="button" class="report-btn">Abrir relatório</button></span>`;
    panel.insertBefore(
        reportRow,
        document.getElementById("ip-conn"),
    );
    const btn = reportRow.querySelector(".report-btn");
    if (btn)
        btn.addEventListener("click", () => openNodeReport(node));
    resolvePendingLinkTitles(panel);

    // Count connections by type
    const connected = allEdges.filter(
        (e) =>
            (e.source?.id ?? e.source) === node.id ||
            (e.target?.id ?? e.target) === node.id,
    );
    const byType = {};
    connected.forEach((e) => {
        byType[e.type] = (byType[e.type] || 0) + 1;
    });

    const connEl = document.getElementById("ip-conn");
    if (!connected.length) {
        connEl.textContent = "Nenhuma conexão";
    } else {
        connEl.textContent = Object.entries(byType)
            .map(([t, n]) => `${n}× ${t.replace("codigo-", "")}`)
            .join(" · ");
    }

    panel.style.display = "block";
    activeInfoNode = node;
    updateInfoPanelPosition();
    trackInfoPanel();
    panel.style.animation = "none";
    requestAnimationFrame(() => {
        panel.style.animation = "";
    });
}

initInfoPanelDrag();

/* ═══════════════════════════════════════════════════════════════
           STATUS DOT
        ═══════════════════════════════════════════════════════════════ */
function setStatus(state) {
    const dot = document.getElementById("status-dot");
    if (!dot) return;
    dot.className = "";
    if (state) dot.classList.add(state);
}

/* ═══════════════════════════════════════════════════════════════
           SUPABASE LOADER
        ═══════════════════════════════════════════════════════════════ */
async function sbFetch(path) {
    const cfg = window.SUPABASE_CONFIG;
    const res = await fetch(cfg.url + "/rest/v1/" + path, {
        headers: { apikey: cfg.key, Authorization: "Bearer " + cfg.key },
    });
    if (!res.ok) throw new Error("supabase: " + res.status + " " + (await res.text()));
    return res.json();
}

async function loadFromSupabase() {
    setStatus("load");
    try {
        const [aulas, discs, escolas] = await Promise.all([
            sbFetch("aulas?select=*&order=data"),
            sbFetch("disciplinas?select=*"),
            sbFetch("escolas?select=*"),
        ]);
        const discMap = {};
        discs.forEach((d) => (discMap[d.id] = d.nome));
        const escolaMap = {};
        escolas.forEach((e) => (escolaMap[e.id] = e.nome));

        // Convert Supabase rows to CSV-like objects for csvToGraph()
        const rows = aulas
            .filter((a) => a.data || a.codigo)
            .map((a) => ({
                "código": a.codigo || "",
                "data": a.data || "",
                "escola": escolaMap[a.escola_id] || a.escola_id || "",
                "disciplina": discMap[a.disciplina_id] || a.disciplina_id || "",
                "turno": "",
                "ano": a.ano || "",
                "turma": a.turma_id || "",
                "períodos": a.periodos != null ? String(a.periodos) : "",
                "tema": a.tema || "",
                "habilidades": "",
                "objetos do conhecimento": a.objetos_conhecimento || "",
                "expectativas": a.expectativas || "",
                "experiências": "",
                "avaliação": a.avaliacao_ref || "",
                "material": a.material || "",
                "parecer": a.parecer || "",
                "análise": "",
                "observação": a.observacao || "",
            }));

        if (!rows.length) {
            setStatus("err");
            alert("Nenhuma aula encontrada no Supabase.");
            return;
        }

        const { nodes, edges } = csvToGraph(rows);

        if (!nodes.length) {
            setStatus("err");
            alert("Nenhum dado encontrado no Supabase.");
            return;
        }

        setStatus("ok");
        document.getElementById("time-panel").style.display = "block";
        renderGraph(nodes, edges);
    } catch (err) {
        console.error("Erro ao carregar do Supabase:", err);
        setStatus("err");
        alert("Erro ao carregar dados do Supabase:\n" + err.message);
    }
}

/* ═══════════════════════════════════════════════════════════════
           LOAD CSV
        ═══════════════════════════════════════════════════════════════ */
async function loadCSV(url) {
    if (!url || !url.trim()) return;
    setStatus("load");
    const fetchUrl = normalizeCsvUrl(url);
    urlInput.value = fetchUrl;

    const fetched = await fetchCsvWithFallback(fetchUrl);
    if (!fetched.ok) {
        const kind = classifyFetchFailure(fetched.attempts);
        const tips =
            kind === "dns" || kind === "network"
                ? "Parece falha de rede/DNS no navegador.\nVerifique a conexão e tente novamente."
                : kind === "forbidden"
                  ? "Os proxies retornaram bloqueio (403). Tente usar uma URL CSV publicada em modo público."
                  : kind === "not_found"
                    ? "A URL parece inválida ou não encontrada (404)."
                    : "Não foi possível ler a URL informada.";
        setStatus("err");

        // Log no console para debug
        console.error("Falha ao carregar CSV:", fetched.attempts);

        alert(
            "Não foi possível carregar a planilha.\n\n" +
                tips +
                "\n\nVerifique também:\n" +
                '1. A URL é do tipo "Publicar na Web → CSV"\n' +
                "2. A planilha é pública\n" +
                "3. Abra o Console (F12) para ver os detalhes do erro\n\n" +
                "Tentativas:\n" +
                summarizeFetchAttempts(fetched.attempts) +
                "\n\nProxy usado: " +
                (fetched.source || "nenhum"),
        );
        return;
    }

    const text = fetched.text;
    if (looksLikeHtmlPayload(text)) {
        setStatus("err");
        alert(
            "A URL respondeu HTML em vez de CSV.\n\n" +
                "Use uma URL de planilha publicada como CSV (ou um link de edição pública do Google Sheets).\n\n" +
                "Fonte usada: " +
                fetched.source,
        );
        return;
    }

    const parsed = Papa.parse(text, {
        header: true,
        skipEmptyLines: true,
        trimHeaders: true,
    });

    if (!parsed.data?.length) {
        setStatus("err");
        alert("A planilha foi carregada, mas não contém dados.");
        return;
    }

    const { nodes, edges } = csvToGraph(parsed.data);

    if (!nodes.length) {
        setStatus("err");
        alert(
            "Nenhum dado encontrado. Verifique as colunas da planilha.",
        );
        return;
    }

    localStorage.setItem(LS_KEY, fetchUrl);
    setStatus("ok");
    document.getElementById("time-panel").style.display = "block";
    renderGraph(nodes, edges);
}

/* ═══════════════════════════════════════════════════════════════
           UI EVENTS
        ═══════════════════════════════════════════════════════════════ */
const urlInput = document.getElementById("url-input");

document
    .getElementById("btn-load")
    .addEventListener("click", () => loadCSV(urlInput.value));
urlInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") loadCSV(urlInput.value);
});

document
    .getElementById("btn-clear")
    .addEventListener("click", () => {
        urlInput.value = "";
        localStorage.removeItem(LS_KEY);
        setStatus("");
        allNodes = [];
        allEdges = [];
        activeFilter = "todos";
        activeFilters = {
            ano: "",
            turma: "",
            escola: "",
            disciplina: "",
            objeto: "",
            habilidade: "",
            parecer: "",
            avaliacao: "",
            dateStart: null,
            dateEnd: null,
        };
        document.getElementById("date-start").value = "";
        document.getElementById("date-end").value = "";
        document.getElementById("time-panel").style.display =
            "none";
        visibleTypes = new Set([
            "codigo",
            "objeto",
            "habilidade",
            "avaliacao",
            "ano",
            "turma",
            "escola",
        ]);
        showLabels = true;
        directNeighborIds = null;
        clickedNodeId = null;
        activeInfoNode = null;
        if (graphInstance)
            graphInstance.graphData({ nodes: [], links: [] });
        document.getElementById("empty-state").style.display =
            "flex";
        document.getElementById("info-panel").style.display =
            "none";
        document.getElementById("legend").style.display = "none";
        document.getElementById("stats").style.display = "none";
        updateStats([], []);
        document.getElementById("controls-panel").style.display =
            "none";
        closeMobilePanels();

        // Show header again when cleared
        const hControls =
            document.getElementById("header-controls");
        const hToggle = document.getElementById("toggle-header");
        if (hControls && hToggle) {
            hControls.style.display = "flex";
            hToggle.checked = true;
        }
    });

window.addEventListener("resize", () => {
    if (!isMobileViewport()) {
        closeMobilePanels();
        const legend = document.getElementById("legend");
        if (legend && allNodes.length)
            legend.style.display = "block";
    } else {
        const legend = document.getElementById("legend");
        if (legend && mobilePanelOpen !== "legend")
            legend.style.display = "none";
    }

    if (!graphInstance) return;
    const c = document.getElementById("graph-container");
    graphInstance.width(c.offsetWidth).height(c.offsetHeight);
    if (activeInfoNode) updateInfoPanelPosition();
});

/* ── Settings Toggle ─────────────────────────────────────── */
document
    .getElementById("btn-settings-toggle")
    .addEventListener("click", () => {
        const dropdown =
            document.getElementById("settings-dropdown");
        dropdown.style.display =
            dropdown.style.display === "flex" ? "none" : "flex";
    });

const mobileBackdrop = document.getElementById(
    "mobile-panel-backdrop",
);
const btnMobileFilters =
    document.getElementById("btn-mobile-filters");
const btnMobileLegend =
    document.getElementById("btn-mobile-legend");
const btnMobileCloseFilters = document.getElementById(
    "btn-mobile-close-filters",
);

if (mobileBackdrop)
    mobileBackdrop.addEventListener("click", closeMobilePanels);
if (btnMobileFilters)
    btnMobileFilters.addEventListener("click", () =>
        openMobilePanel("filters"),
    );
if (btnMobileLegend)
    btnMobileLegend.addEventListener("click", () =>
        openMobilePanel("legend"),
    );
if (btnMobileCloseFilters)
    btnMobileCloseFilters.addEventListener(
        "click",
        closeMobilePanels,
    );

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMobilePanels();
});

/* ── Theme Toggle Removed ── */
let currentTheme = "light";
document.documentElement.setAttribute("data-theme", currentTheme);

/* ── Header Toggle ────────────────────────────────────────── */
document
    .getElementById("toggle-header")
    .addEventListener("change", (e) => {
        const hControls =
            document.getElementById("header-controls");
        if (hControls) {
            hControls.style.display = e.target.checked
                ? "flex"
                : "none";
        }
    });

/* ── TIME SELECTORS ── */
document
    .getElementById("date-start")
    .addEventListener("change", (e) => {
        activeFilters.dateStart = e.target.value
            ? new Date(e.target.value + "T00:00:00")
            : null;
        applyFilter();
    });
document
    .getElementById("date-end")
    .addEventListener("change", (e) => {
        activeFilters.dateEnd = e.target.value
            ? new Date(e.target.value + "T23:59:59")
            : null;
        applyFilter();
    });

/* ── Auto-load from localStorage or Supabase ─────────────── */
window.addEventListener("DOMContentLoaded", () => {
    closeMobilePanels();
    updateStats([], []);
    const emptyState = document.getElementById("empty-state");
    if (emptyState && !emptyState.innerHTML.trim()) {
        emptyState.innerHTML = getEmptyStateMarkup();
    }
    if (window.SUPABASE_CONFIG) {
        const hCtrl = document.getElementById("header-controls");
        if (hCtrl) hCtrl.style.display = "none";
        loadFromSupabase();
    } else {
        const saved = localStorage.getItem(LS_KEY) || DEFAULT_URL;
        urlInput.value = saved;
        loadCSV(saved);
    }
});
