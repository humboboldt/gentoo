
/* ═══════════════════════════════════════════════════════════════
   CONSTANTS & STATE
═══════════════════════════════════════════════════════════════ */
const LS_KEY = 'grafo_csv_url';
const DEFAULT_URL = 'https://docs.google.com/spreadsheets/d/e/YOUR_SHEETS_PUB_ID/pub?gid=YOUR_GID&single=true&output=csv';

let graphInstance = null;
let allNodes = [];
let allEdges = [];
let activeFilter = 'Todos';
let visibleTypes = new Set(['codigo', 'objeto', 'habilidade', 'avaliacao', 'ano', 'turma', 'escola', 'parecer']);
let directNeighborIds = null; // Set of ids that should be fully visible, others faded
let clickedNodeId = null; // Specifically clicked node
let activeFilters = { ano: '', turma: '', escola: '', disciplina: '', objeto: '', habilidade: '', parecer: '', avaliacao: '' };
let showLabels = true;
let disciplinaColors = {};

/* Node type visual config */
const TYPE_CFG = {
    codigo: { color: null, baseR: 7, label: 'Código' },
    ano: { color: '#eab308', baseR: 8, label: 'Ano' },
    turma: { color: '#f59e0b', baseR: 7, label: 'Turma' },
    escola: { color: '#ec4899', baseR: 8, label: 'Escola' },
    objeto: { color: '#06b6d4', baseR: 6, label: 'Objetos do Conhecimento' },
    habilidade: { color: '#f97316', baseR: 5, label: 'Habilidade' },
    avaliacao: { color: '#a855f7', baseR: 5, label: 'Avaliação' },
    parecer: { color: '#facc15', baseR: 5, label: 'Parecer' },
};

/* ═══════════════════════════════════════════════════════════════
   COLOR PALETTE — deterministic HSL by discipline
═══════════════════════════════════════════════════════════════ */
function generatePalette(disciplines) {
    const colors = {};
    disciplines.forEach((disc, i) => {
        const hue = Math.round((i / Math.max(disciplines.length, 1)) * 320 + 20);
        colors[disc] = `hsl(${hue}, 72%, 58%)`;
    });
    return colors;
}

function getNodeColor(node) {
    if (node.type === 'código') return disciplinaColors[node.disciplina] || '#6b7694';
    return TYPE_CFG[node.type]?.color || '#6b7694';
}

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
    const norm = (s) => (s || '').trim();

    const nodeMap = new Map(); // "type::value" → node object
    const edges = [];
    const edgeSet = new Set();
    let nextId = 0;

    const sampleKeys = Object.keys(rows[0] || {});
    const findCol = (...candidates) => {
        for (const c of candidates) {
            const found = sampleKeys.find(k => k.trim().toLowerCase() === c.toLowerCase());
            if (found) return found;
        }
        return null;
    };

    const COL_CODIGO = findCol('código', 'codigo');
    const COL_DISC = findCol('disiciplina', 'disciplina');
    const COL_OBJETO = findCol('objetos do conhecimento');
    const COL_ANO = findCol('ano', 'ano/série');
    const COL_TURMA = findCol('turma');
    const COL_DATA = findCol('data');
    const COL_ESCOLA = findCol('escola');
    const COL_HAB1 = findCol('habilidade 1');
    const COL_HAB2 = findCol('habilidade 2');
    const COL_HAB3 = findCol('habilidade 3');
    const COL_HAB4 = findCol('habilidade 4');
    const COL_HABS = findCol('habilidades');
    const COL_AVAL = findCol('avaliação', 'avaliacao');
    const COL_PARECER = findCol('parecer', 'pareceres');

    /* get-or-create a typed node */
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

    /* add edge once (undirected dedup) */
    const addEdge = (a, b, type) => {
        if (!a || !b || a.id === b.id) return;
        const key = [Math.min(a.id, b.id), Math.max(a.id, b.id), type].join('|');
        if (!edgeSet.has(key)) {
            edgeSet.add(key);
            edges.push({ source: a.id, target: b.id, type });
        }
    };

    rows.forEach(row => {
        const codigo = norm(COL_CODIGO ? row[COL_CODIGO] : '');
        const disc = norm(COL_DISC ? row[COL_DISC] : '');
        const objeto = norm(COL_OBJETO ? row[COL_OBJETO] : '');
        const anoVal = norm(COL_ANO ? row[COL_ANO] : '');
        const turma = norm(COL_TURMA ? row[COL_TURMA] : '');
        const data = norm(COL_DATA ? row[COL_DATA] : '');
        const escola = norm(COL_ESCOLA ? row[COL_ESCOLA] : '');
        const aval = norm(COL_AVAL ? row[COL_AVAL] : '');
        const parecer = norm(COL_PARECER ? row[COL_PARECER] : '');

        // All habilidade columns
        const habs = [
            norm(COL_HABS ? row[COL_HABS] : ''),
            norm(COL_HAB1 ? row[COL_HAB1] : ''),
            norm(COL_HAB2 ? row[COL_HAB2] : ''),
            norm(COL_HAB3 ? row[COL_HAB3] : ''),
            norm(COL_HAB4 ? row[COL_HAB4] : ''),
        ].filter(h => h && !/^[☆★\s]+$/.test(h)); // strip star ratings

        // Skip fully empty rows
        if (!codigo && !disc && !turma) return;

        /* ── Código node ── */
        const codigoNode = codigo
            ? upsert('codigo', codigo, {
                disciplina: disc || 'Sem Disciplina',
                turma, data, escola,
                turmas: new Set([turma].filter(Boolean)),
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

        /* ── Ano, Turma e Escola nodes ── */
        if (codigoNode && anoVal) {
            const anoNode = upsert('ano', anoVal);
            addEdge(codigoNode, anoNode, 'codigo-ano');
        }
        if (codigoNode && turma) {
            const turmaNode = upsert('turma', turma);
            addEdge(codigoNode, turmaNode, 'codigo-turma');
        }
        if (codigoNode && escola) {
            const escolaNode = upsert('escola', escola);
            addEdge(codigoNode, escolaNode, 'codigo-escola');
        }

        /* ── Objeto do conhecimento ── */
        if (objeto) {
            const objNode = upsert('objeto', objeto);
            addEdge(codigoNode, objNode, 'codigo-objeto');
        }

        /* ── Habilidades ── */
        habs.forEach(h => {
            const habNode = upsert('habilidade', h);
            addEdge(codigoNode, habNode, 'codigo-habilidade');
        });

        /* ── Avaliação ── (skip star-only values) */
        if (aval && !/^[☆★\s]+$/.test(aval)) {
            const avalNode = upsert('avaliacao', aval);
            addEdge(codigoNode, avalNode, 'codigo-avaliacao');
        }

        /* ── Parecer ── */
        if (parecer) {
            const parecerNode = upsert('parecer', parecer);
            addEdge(codigoNode, parecerNode, 'codigo-parecer');
        }
    });

    return { nodes: Array.from(nodeMap.values()), edges };
}

/* ═══════════════════════════════════════════════════════════════
   CONTROLS AND FILTERS
═══════════════════════════════════════════════════════════════ */
function buildFilterBar() {
    const panel = document.getElementById('controls-panel');

    // Popula os selects dropdown
    const anos = [...new Set(allNodes.filter(n => n.type === 'ano').map(n => n.label))].sort();
    const turmas = [...new Set(allNodes.filter(n => n.type === 'turma').map(n => n.label))].sort();
    const escolas = [...new Set(allNodes.filter(n => n.type === 'escola').map(n => n.label))].sort();
    const disciplinas = [...new Set(allNodes.filter(n => n.type === 'codigo').map(n => n.disciplina))].filter(Boolean).sort();

    const selAno = document.getElementById('sel-ano');
    const selTurma = document.getElementById('sel-turma');
    const selEscola = document.getElementById('sel-escola');
    const selDisciplina = document.getElementById('sel-disciplina');
    const selObjeto = document.getElementById('sel-objeto');
    const selHabilidade = document.getElementById('sel-habilidade');
    const selParecer = document.getElementById('sel-parecer');
    const selAvaliacao = document.getElementById('sel-avaliacao');

    const objetos = [...new Set(allNodes.filter(n => n.type === 'objeto').map(n => n.label))].sort();
    const habilidades = [...new Set(allNodes.filter(n => n.type === 'habilidade').map(n => n.label))].sort();
    const pareceres = [...new Set(allNodes.filter(n => n.type === 'parecer').map(n => n.label))].sort();
    const avaliacoes = [...new Set(allNodes.filter(n => n.type === 'avaliacao').map(n => n.label))].sort();

    selAno.innerHTML = '<option value="">Todos os Anos</option>' + anos.map(a => `<option value="${a}">${a}</option>`).join('');
    selTurma.innerHTML = '<option value="">Todas as Turmas</option>' + turmas.map(t => `<option value="${t}">${t}</option>`).join('');
    selEscola.innerHTML = '<option value="">Todas as Escolas</option>' + escolas.map(e => `<option value="${e}">${e}</option>`).join('');
    selDisciplina.innerHTML = '<option value="">Todas as Disciplinas</option>' + disciplinas.map(d => `<option value="${d}">${d}</option>`).join('');
    selObjeto.innerHTML = '<option value="">Todos Objetos do Conhecimento</option>' + objetos.map(o => `<option value="${o}">${o}</option>`).join('');
    selHabilidade.innerHTML = '<option value="">Todas Habilidades</option>' + habilidades.map(h => `<option value="${h}">${h}</option>`).join('');
    selParecer.innerHTML = '<option value="">Todos Pareceres</option>' + pareceres.map(p => `<option value="${p}">${p}</option>`).join('');
    selAvaliacao.innerHTML = '<option value="">Todas Avaliações</option>' + avaliacoes.map(o => `<option value="${o}">${o}</option>`).join('');

    // Restaura
    selAno.value = activeFilters.ano;
    selTurma.value = activeFilters.turma;
    selEscola.value = activeFilters.escola;
    selDisciplina.value = activeFilters.disciplina;
    selObjeto.value = activeFilters.objeto;
    selHabilidade.value = activeFilters.habilidade;
    selParecer.value = activeFilters.parecer;
    selAvaliacao.value = activeFilters.avaliacao;

    const updateSelects = () => {
        activeFilters.ano = selAno.value;
        activeFilters.turma = selTurma.value;
        activeFilters.escola = selEscola.value;
        activeFilters.disciplina = selDisciplina.value;
        activeFilters.objeto = selObjeto.value;
        activeFilters.habilidade = selHabilidade.value;
        activeFilters.parecer = selParecer.value;
        activeFilters.avaliacao = selAvaliacao.value;
        applyFilter();
    };

    selAno.onchange = updateSelects;
    selTurma.onchange = updateSelects;
    selEscola.onchange = updateSelects;
    selDisciplina.onchange = updateSelects;
    selObjeto.onchange = updateSelects;
    selHabilidade.onchange = updateSelects;
    selParecer.onchange = updateSelects;
    selAvaliacao.onchange = updateSelects;

    // Visibility Toggles
    const checks = panel.querySelectorAll('input[type="checkbox"]:not(#toggle-labels)');
    checks.forEach(chk => {
        chk.checked = visibleTypes.has(chk.value);
        chk.onchange = (e) => {
            if (e.target.checked) visibleTypes.add(e.target.value);
            else visibleTypes.delete(e.target.value);
            applyFilter();
        };
    });

    const toggleLabelsBtn = document.getElementById('toggle-labels');
    toggleLabelsBtn.checked = showLabels;
    toggleLabelsBtn.onchange = (e) => {
        showLabels = e.target.checked;
        // Force re-render of canvas by slightly nudging or just repainting
        if (graphInstance) graphInstance.nodeRelSize(4.0001); // hack to force redraw
        if (graphInstance) graphInstance.nodeRelSize(4);
    };

    panel.style.display = 'block';
}

/* ═══════════════════════════════════════════════════════════════
   LEGEND — node types + discipline colours
═══════════════════════════════════════════════════════════════ */
function buildLegend() {
    const container = document.getElementById('legend-items');
    container.innerHTML = '';

    /* ── Node type section ── */
    const typeHeader = document.createElement('div');
    typeHeader.style.cssText = 'font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#6b7694;margin-bottom:6px;margin-top:2px';
    typeHeader.textContent = 'Tipos de nó';
    container.appendChild(typeHeader);

    const typeColors = {
        codigo: 'A disciplina',
        ano: '#eab308',
        escola: '#ec4899',
        objeto: '#06b6d4',
        habilidade: '#f97316',
        avaliacao: '#a855f7',
        parecer: '#facc15',
    };
    const typeLabels = {
        codigo: 'Aulas / Código',
        ano: 'Ano/Série',
        escola: 'Escola',
        objeto: 'Objetos do Conhecimento',
        habilidade: 'Habilidade',
        avaliacao: 'Avaliação',
        parecer: 'Parecer',
    };
    Object.entries(typeLabels).forEach(([type, label]) => {
        const color = type === 'codigo' ? '#6b7694' : typeColors[type];
        const item = document.createElement('div');
        item.className = 'legend-item';
        item.innerHTML = `<span class="legend-dot" style="background:${color}"></span><span>${label}</span>`;
        container.appendChild(item);
    });

    /* ── Discipline section ── */
    if (Object.keys(disciplinaColors).length) {
        const discHeader = document.createElement('div');
        discHeader.style.cssText = 'font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#6b7694;margin-top:10px;margin-bottom:6px';
        discHeader.textContent = 'Disciplinas';
        container.appendChild(discHeader);

        Object.entries(disciplinaColors).forEach(([disc, color]) => {
            const item = document.createElement('div');
            item.className = 'legend-item';
            item.innerHTML = `<span class="legend-dot" style="background:${color}"></span><span>${disc}</span>`;
            container.appendChild(item);
        });
    }

    document.getElementById('legend').style.display = 'block';
}

/* ═══════════════════════════════════════════════════════════════
   APPLY FILTER
   • "Todos"     → show all nodes
   • turma "82"  → show código nodes for that turma + all their
                   directly connected objeto/habilidade/avaliacao nodes
═══════════════════════════════════════════════════════════════ */
function applyFilter() {
    if (!graphInstance) return;

    // 1. Filter by specific entity selections
    let allowedNodeIds = null;

    if (activeFilters.ano || activeFilters.escola || activeFilters.disciplina || activeFilters.objeto || activeFilters.habilidade || activeFilters.parecer || activeFilters.avaliacao) {
        // Find all 'codigo' nodes that match the criteria
        let matchingCodigoNodes = allNodes.filter(n => {
            if (n.type !== 'codigo') return false;
            let match = true;
            if (activeFilters.ano && (!n.anos || !n.anos.has(activeFilters.ano))) match = false;
            if (activeFilters.turma && (!n.turmas || !n.turmas.has(activeFilters.turma))) match = false;
            if (activeFilters.escola && n.escola !== activeFilters.escola) match = false;
            if (activeFilters.disciplina && n.disciplina !== activeFilters.disciplina) match = false;

            if (match && (activeFilters.objeto || activeFilters.habilidade || activeFilters.parecer || activeFilters.avaliacao)) {
                const connections = allEdges.filter(e => (e.source?.id ?? e.source) === n.id || (e.target?.id ?? e.target) === n.id);
                const connectedNodes = connections.map(e => {
                    const otherId = (e.source?.id ?? e.source) === n.id ? (e.target?.id ?? e.target) : (e.source?.id ?? e.source);
                    return allNodes.find(n2 => n2.id === otherId);
                }).filter(Boolean);

                if (activeFilters.objeto && !connectedNodes.some(cn => cn.type === 'objeto' && cn.label === activeFilters.objeto)) match = false;
                if (activeFilters.habilidade && !connectedNodes.some(cn => cn.type === 'habilidade' && cn.label === activeFilters.habilidade)) match = false;
                if (activeFilters.parecer && !connectedNodes.some(cn => cn.type === 'parecer' && cn.label === activeFilters.parecer)) match = false;
                if (activeFilters.avaliacao && !connectedNodes.some(cn => cn.type === 'avaliacao' && cn.label === activeFilters.avaliacao)) match = false;
            }

            return match;
        });

        allowedNodeIds = new Set(matchingCodigoNodes.map(n => n.id));

        // Add neighbors of those valid codigo nodes
        allEdges.forEach(e => {
            const src = e.source?.id ?? e.source;
            const tgt = e.target?.id ?? e.target;
            if (allowedNodeIds.has(src)) allowedNodeIds.add(tgt);
            if (allowedNodeIds.has(tgt)) allowedNodeIds.add(src);
        });
    }

    // 2. Filter by node type visibility
    const finalNodes = allNodes.filter(n => {
        if (!visibleTypes.has(n.type)) return false;
        if (allowedNodeIds && !allowedNodeIds.has(n.id)) return false;
        return true;
    });

    const finalIds = new Set(finalNodes.map(n => n.id));

    const finalEdges = allEdges.filter(e => {
        const src = e.source?.id ?? e.source;
        const tgt = e.target?.id ?? e.target;
        return finalIds.has(src) && finalIds.has(tgt);
    });

    graphInstance.graphData({ nodes: finalNodes, links: finalEdges });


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
    if (directNeighborIds !== null && !directNeighborIds.has(node.id)) {
        isFocused = false;
        ctx.globalAlpha = 0.15; // fade out indirect nodes
    } else {
        ctx.globalAlpha = 1.0;
    }

    ctx.shadowColor = color;
    ctx.shadowBlur = isFocused ? 10 : 0;

    ctx.fillStyle = color;
    ctx.beginPath();

    switch (node.type) {
        case 'codigo':
        case 'ano':
        case 'turma':
        case 'escola':
            // Circle
            ctx.arc(x, y, r, 0, 2 * Math.PI);
            break;
        case 'parecer':
            // Star ☆
            let spikes = 5;
            let outerRadius = r;
            let innerRadius = r / 2;
            let rot = Math.PI / 2 * 3;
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
        case 'objeto':
            // Diamond ◆
            ctx.moveTo(x, y - r);
            ctx.lineTo(x + r, y);
            ctx.lineTo(x, y + r);
            ctx.lineTo(x - r, y);
            ctx.closePath();
            break;

        case 'habilidade':
            // Triangle ▲
            ctx.moveTo(x, y - r);
            ctx.lineTo(x + r * 0.9, y + r * 0.6);
            ctx.lineTo(x - r * 0.9, y + r * 0.6);
            ctx.closePath();
            break;

        case 'avaliacao':
            // Square ■
            ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
            break;

        default:
            ctx.arc(x, y, r, 0, 2 * Math.PI);
    }

    ctx.fill();
    ctx.shadowBlur = 0;

    // Label on zoom (visível quando mais longe)
    if (showLabels && globalScale >= 0.4) {
        const maxLen = 30;
        let lbl = (node.label || '').toLowerCase();
        lbl = lbl.length > maxLen ? lbl.slice(0, maxLen) + '…' : lbl;
        ctx.font = `${Math.max(10 / globalScale, 2.5)}px 'Manrope', sans-serif`;
        ctx.fillStyle = currentTheme === 'dark' ? '#e2e8f0' : '#0f172a';
        ctx.textAlign = 'center';
        ctx.globalAlpha = isFocused ? 1.0 : 0.3; // labels of faded nodes also faded
        ctx.fillText(lbl, x, y + r + 2 + (7 / globalScale));
    }
    ctx.globalAlpha = 1.0; // reset
}

/* ═══════════════════════════════════════════════════════════════
   RENDER GRAPH
═══════════════════════════════════════════════════════════════ */
function renderGraph(nodes, edges) {
    allNodes = nodes;
    allEdges = edges;

    document.getElementById('empty-state').style.display = 'none';
    document.getElementById('stats').style.display = 'block';

    // Discipline palette (only from codigo nodes)
    const disciplines = [...new Set(
        nodes.filter(n => n.type === 'codigo').map(n => n.disciplina).filter(Boolean)
    )];
    disciplinaColors = generatePalette(disciplines);

    buildLegend();
    buildFilterBar();

    // Degree pre-calc for sizing
    nodes.forEach(n => {
        n.__deg = edges.filter(e =>
            (e.source?.id ?? e.source) === n.id ||
            (e.target?.id ?? e.target) === n.id
        ).length;
    });

    const container = document.getElementById('graph-container');

    // Destroy previous instance
    if (graphInstance) {
        graphInstance._destructor && graphInstance._destructor();
        container.innerHTML = '';
        const es = document.createElement('div');
        es.id = 'empty-state'; es.style.display = 'none';
        container.appendChild(es);
    }

    graphInstance = ForceGraph()(container)
        .width(container.offsetWidth)
        .height(container.offsetHeight)
        .backgroundColor(getComputedStyle(document.body).getPropertyValue('--bg').trim())
        .nodeId('id')
        .nodeLabel(n => `[${n.type}] ${n.label}`.toLowerCase())
        .nodeCanvasObject((node, ctx, gs) => drawNode(node, ctx, gs))
        .nodeCanvasObjectMode(() => 'replace')
        .linkColor(link => {
            let baseColor = link.type === 'codigo-objeto' ? '#06b6d4' :
                link.type === 'codigo-habilidade' ? '#f97316' :
                    link.type === 'codigo-avaliacao' ? '#a855f7' :
                        link.type === 'codigo-ano' ? '#eab308' :
                            link.type === 'codigo-turma' ? '#f59e0b' :
                                link.type === 'codigo-escola' ? '#ec4899' :
                                    link.type === 'codigo-parecer' ? '#facc15' :
                                        '#5b7cf6';

            let srcId = link.source?.id ?? link.source;
            let tgtId = link.target?.id ?? link.target;
            let isDirect = directNeighborIds === null || (directNeighborIds.has(srcId) && directNeighborIds.has(tgtId));
            return baseColor + (isDirect ? '66' : '15'); // hex transparency (stronger if direct, faded if indirect)
        })
        .linkWidth(link =>
            link.type === 'codigo-habilidade' ? 1.2 :
                link.type === 'codigo-objeto' ? 1.5 :
                    link.type === 'codigo-avaliacao' ? 1.0 : 1
        )
        .linkDirectionalParticles(0)
        .d3Force('charge', d3.forceManyBody().strength(-200))
        .d3Force('link', d3.forceLink().id(n => n.id).distance(90))
        .d3Force('collision', d3.forceCollide(20))
        .onNodeHover(node => { container.style.cursor = node ? 'pointer' : 'default'; })
        .onNodeClick(node => { if (node) showInfoPanel(node); })
        .onBackgroundClick(() => { document.getElementById('info-panel').style.display = 'none'; });

    graphInstance.graphData({ nodes, links: edges });


}

/* ═══════════════════════════════════════════════════════════════
   INFO PANEL
═══════════════════════════════════════════════════════════════ */
function showInfoPanel(node) {
    const panel = document.getElementById('info-panel');
    const color = getNodeColor(node);
    const cfg = TYPE_CFG[node.type] || {};

    document.getElementById('ip-title').innerHTML =
        `<span class="node-color" style="background:${color}"></span>${node.label}`;

    // Show type badge, hide fixed fields then populate what's available
    document.getElementById('ip-cod').textContent = cfg.label || node.type;
    document.getElementById('ip-disc').textContent = node.disciplina || '—';
    document.getElementById('ip-ano').textContent = node.anos ? [...node.anos].sort().join(', ') : (node.ano || '—');
    document.getElementById('ip-turma').textContent = node.turmas ? [...node.turmas].sort().join(', ') : (node.turma || '—');
    document.getElementById('ip-data').textContent = node.data || '—';
    document.getElementById('ip-escola').textContent = node.escola || '—';
    document.getElementById('ip-tema').textContent = '—';
    document.getElementById('ip-habs').textContent = '—';

    // Count connections by type
    const connected = allEdges.filter(e =>
        (e.source?.id ?? e.source) === node.id ||
        (e.target?.id ?? e.target) === node.id
    );
    const byType = {};
    connected.forEach(e => { byType[e.type] = (byType[e.type] || 0) + 1; });

    const connEl = document.getElementById('ip-conn');
    if (!connected.length) {
        connEl.textContent = 'Nenhuma conexão';
    } else {
        connEl.textContent = Object.entries(byType)
            .map(([t, n]) => `${n}× ${t.replace('codigo-', '')}`)
            .join(' · ');
    }

    panel.style.display = 'block';
    panel.style.animation = 'none';
    requestAnimationFrame(() => { panel.style.animation = ''; });
}

/* ═══════════════════════════════════════════════════════════════
   STATUS DOT
═══════════════════════════════════════════════════════════════ */
function setStatus(state) {
    const dot = document.getElementById('status-dot');
    dot.className = '';
    if (state) dot.classList.add(state);
}

/* ═══════════════════════════════════════════════════════════════
   LOAD CSV
═══════════════════════════════════════════════════════════════ */
async function loadCSV(url) {
    if (!url || !url.trim()) return;
    setStatus('load');
    const fetchUrl = url.trim();
    const proxyUrl = `https://corsproxy.io/?url=${encodeURIComponent(fetchUrl)}`;

    let text = '';
    try {
        const res = await fetch(fetchUrl, { cache: 'no-store' });
        if (!res.ok) throw new Error('direct-fail');
        text = await res.text();
    } catch (_) {
        try {
            const res = await fetch(proxyUrl, { cache: 'no-store' });
            if (!res.ok) throw new Error('CORS proxy failed');
            text = await res.text();
        } catch (err) {
            setStatus('err');
            alert('Não foi possível carregar a planilha.\n\nCertifique-se de que:\n1. A URL é do tipo "Publicar na Web → CSV"\n2. A planilha é pública\n\nErro: ' + err.message);
            return;
        }
    }

    const parsed = Papa.parse(text, { header: true, skipEmptyLines: true, trimHeaders: true });

    if (!parsed.data?.length) {
        setStatus('err');
        alert('A planilha foi carregada, mas não contém dados.');
        return;
    }

    const { nodes, edges } = csvToGraph(parsed.data);

    if (!nodes.length) {
        setStatus('err');
        alert('Nenhum dado encontrado. Verifique as colunas da planilha.');
        return;
    }

    localStorage.setItem(LS_KEY, fetchUrl);
    setStatus('ok');
    renderGraph(nodes, edges);
}

/* ═══════════════════════════════════════════════════════════════
   UI EVENTS
═══════════════════════════════════════════════════════════════ */
const urlInput = document.getElementById('url-input');

document.getElementById('btn-load').addEventListener('click', () => loadCSV(urlInput.value));
urlInput.addEventListener('keydown', e => { if (e.key === 'Enter') loadCSV(urlInput.value); });

document.getElementById('btn-clear').addEventListener('click', () => {
    urlInput.value = '';
    localStorage.removeItem(LS_KEY);
    setStatus('');
    allNodes = []; allEdges = []; activeFilter = 'Todos';
    activeFilters = { ano: '', turma: '', escola: '', disciplina: '', objeto: '', habilidade: '', parecer: '', avaliacao: '' };
    visibleTypes = new Set(['codigo', 'objeto', 'habilidade', 'avaliacao', 'ano', 'turma', 'escola', 'parecer']);
    showLabels = true;
    directNeighborIds = null;
    clickedNodeId = null;
    if (graphInstance) graphInstance.graphData({ nodes: [], links: [] });
    document.getElementById('empty-state').style.display = 'flex';
    document.getElementById('info-panel').style.display = 'none';
    document.getElementById('legend').style.display = 'none';
    document.getElementById('stats').style.display = 'none';
    document.getElementById('controls-panel').style.display = 'none';
});

window.addEventListener('resize', () => {
    if (!graphInstance) return;
    const c = document.getElementById('graph-container');
    graphInstance.width(c.offsetWidth).height(c.offsetHeight);
});

/* ── Settings Toggle ─────────────────────────────────────── */
document.getElementById('btn-settings-toggle').addEventListener('click', () => {
    const dropdown = document.getElementById('settings-dropdown');
    dropdown.style.display = dropdown.style.display === 'flex' ? 'none' : 'flex';
});

/* ── Theme Toggle ────────────────────────────────────────── */
let currentTheme = 'dark';
document.getElementById('toggle-theme').addEventListener('change', (e) => {
    currentTheme = e.target.checked ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', currentTheme);

    if (graphInstance) {
        graphInstance.backgroundColor(getComputedStyle(document.body).getPropertyValue('--bg').trim());
        // Force label refresh
        graphInstance.nodeCanvasObjectMode(() => 'replace');
    }
});

/* ── Auto-load from localStorage ─────────────────────────── */
window.addEventListener('DOMContentLoaded', () => {
    const saved = localStorage.getItem(LS_KEY) || DEFAULT_URL;
    urlInput.value = saved;
    loadCSV(saved);
});
