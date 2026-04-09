// ── SUPABASE — preencha para acesso público ─────────
// a anon key é segura para deixar no código frontend
const SB_URL = '';   // ex: 'https://xxxx.supabase.co'
const SB_KEY = '';   // sua anon/public key
// ────────────────────────────────────────────────────

// ═══════════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════════
let notes = {};
let currentNoteId = null;
let graphInstance = null;
let graphVisible = true;
let splitMode = true;
let pendingDeleteId = null;
let expandedStrongId = null;
let unsaved = false;
let searchQuery = '';

// ═══════════════════════════════════════════════════
// STORAGE — servidor local (notas-server.py)
// ═══════════════════════════════════════════════════
const API = '/api/notes';

function safeFilename(title) {
  return title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(0, 120) + '.md';
}

function noteToMd(note) {
  const tags = (note.tags || []).length ? `[${note.tags.join(', ')}]` : '[]';
  return `---\nid: ${note.id}\ntitle: ${note.title}\ntype: ${note.type || 'forte'}\ntags: ${tags}\ncreated: ${note.created}\nupdated: ${note.updated}\n---\n${note.content}`;
}

function parseMdFile(text, filename) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const get = (fm, k) => { const r = fm.match(new RegExp(`^${k}:\\s*(.+)$`, 'm')); return r ? r[1].trim() : null; };
  if (!m) {
    const id = generateId();
    const title = filename.replace(/\.md$/, '').replace(/_/g, ' ');
    return { id, title, content: text, tags: [], created: new Date().toISOString(), updated: new Date().toISOString(), type: 'forte', _file: filename };
  }
  const fm = m[1], content = m[2].replace(/^\n/, '');
  const tagsRaw = get(fm, 'tags') || '[]';
  const tags = tagsRaw.replace(/[\[\]]/g, '').split(',').map(t => t.trim()).filter(Boolean);
  return {
    id: get(fm, 'id') || generateId(),
    title: get(fm, 'title') || filename.replace(/\.md$/, ''),
    type: get(fm, 'type') || 'forte',
    tags,
    created: get(fm, 'created') || new Date().toISOString(),
    updated: get(fm, 'updated') || new Date().toISOString(),
    content,
    _file: filename,
  };
}

async function saveNoteToFile(note) {
  const newFilename = safeFilename(note.title);
  const headers = { 'Content-Type': 'text/plain; charset=utf-8' };
  if (note._file && note._file !== newFilename) headers['X-Old-Filename'] = note._file;
  note._file = newFilename;
  try {
    await fetch(`${API}/${encodeURIComponent(newFilename)}`, {
      method: 'PUT', headers, body: noteToMd(note),
    });
  } catch (e) { console.error('saveNoteToFile', e); }
}

async function deleteNoteFile(note) {
  if (!note?._file) return;
  try {
    await fetch(`${API}/${encodeURIComponent(note._file)}`, { method: 'DELETE' });
  } catch (_) {}
}

async function loadNotesFromServer() {
  const res = await fetch(API);
  const list = await res.json();
  notes = {};
  list.forEach(({ filename, content }) => {
    const note = parseMdFile(content, filename);
    if (note) notes[note.id] = note;
  });
}

// ── Server availability overlay ──
function showServerOverlay() {
  document.getElementById('overlay-title').textContent = 'servidor não encontrado';
  document.getElementById('overlay-msg').textContent = 'inicie o servidor local para editar as notas:';
  document.getElementById('overlay-cmd').style.display = 'block';
  document.getElementById('overlay-retry-btn').style.display = 'inline-flex';
  document.getElementById('folder-overlay').classList.remove('hidden');
  document.getElementById('app').style.visibility = 'hidden';
}

function hideServerOverlay() {
  document.getElementById('folder-overlay').classList.add('hidden');
  document.getElementById('app').style.visibility = '';
}

async function retryConnect() {
  document.getElementById('folder-status').textContent = 'conectando...';
  document.getElementById('folder-status').classList.add('visible');
  try {
    await loadNotesFromServer();
    document.getElementById('folder-status').classList.remove('visible');
    hideServerOverlay();
    onServerConnected();
  } catch (_) {
    document.getElementById('folder-status').textContent = 'servidor não encontrado. verifique o terminal.';
  }
}

function onServerConnected() {
  if (Object.keys(notes).length === 0) seedDemoNotes();
  renderSidebar();
  updateNoteCount();
  updateGraph();
  if (Object.keys(notes).length > 0) {
    // open latest forte note, or just latest
    const fortes = Object.values(notes).filter(n => (n.type || 'forte') === 'forte');
    const autoOpen = fortes.length > 0
      ? fortes.sort((a, b) => b.updated.localeCompare(a.updated))[0].id
      : Object.values(notes).sort((a, b) => b.updated.localeCompare(a.updated))[0].id;
    if (autoOpen) openNote(autoOpen);
  }
}

// ═══════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════
async function init() {
  const savedTheme = localStorage.getItem('kg_theme') || 'light';
  document.documentElement.dataset.theme = savedTheme;
  document.getElementById('theme-btn').textContent = savedTheme === 'dark' ? '☀' : '☾';

  renderSidebar();
  initGraph();

  // Init Supabase (if configured — credentials in SB_URL/SB_KEY or ⚙)
  initSupabase();
  if (sbReady) loadCatalog();

  try {
    // Give the server a moment or try to fetch
    await loadNotesFromServer();
    hideServerOverlay();
    onServerConnected();
  } catch (_) {
    // If it fails, try one more time after 500ms before showing overlay
    setTimeout(async () => {
      try {
        await loadNotesFromServer();
        hideServerOverlay();
        onServerConnected();
      } catch (__) {
        showServerOverlay();
      }
    }, 500);
  }

  setInterval(() => { if (unsaved && currentNoteId) saveNote(true); }, 30000);

  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); saveNote(); }
    if ((e.metaKey || e.ctrlKey) && e.key === 'n') { e.preventDefault(); newNote(); }
    if (e.key === 'Escape') collapseExpanded();
  });
}

function saveToStorage() {} // legacy no-op

async function seedDemoNotes() {
  const forte = [
    {
      title: 'revolução industrial',
      content: `# revolução industrial\n\nprocesso de transformação econômica e social iniciado no [[reino unido]] no final do século XVIII.\n\n## causas\n- acúmulo de capital mercantil\n- presença de [[carvão]] e ferro\n- estabilidade política\n\n## consequências\n- [[urbanização]] acelerada\n- surgimento do [[proletariado]]\n- expansão do [[capitalismo]]\n\n#história #economia`,
      tags: ['história', 'economia']
    },
    {
      title: 'urbanização',
      content: `# urbanização\n\nprocesso de crescimento das cidades e aumento da população urbana.\n\n## causas\n- [[revolução industrial]]\n- [[êxodo rural]]\n\n## indicadores\n- taxa de urbanização\n- crescimento vegetativo urbano\n\n#geografia`,
      tags: ['geografia']
    },
    {
      title: 'capitalismo',
      content: `# capitalismo\n\nsistema econômico baseado na propriedade privada dos meios de produção.\n\n## fases\n1. mercantilismo\n2. [[revolução industrial]] → capitalismo industrial\n3. capitalismo financeiro\n4. [[capitalismo informacional]]\n\n#economia`,
      tags: ['economia']
    },
  ];

  const fraca = [
    {
      title: 'êxodo rural',
      content: `# êxodo rural\n\nmigração da população do campo para a cidade.\n\n## causas\n- mecanização agrícola\n- busca por emprego na [[revolução industrial]]\n- [[urbanização]] como polo de atração\n\n#geografia #brasil`,
      tags: ['geografia', 'brasil']
    },
    {
      title: 'capitalismo informacional',
      content: `# capitalismo informacional\n\nfase do [[capitalismo]] onde o valor é gerado pela informação e dados.\n\n## características\n- plataformas digitais\n- big data e IA\n- trabalho imaterial\n\n#economia #tecnologia`,
      tags: ['economia', 'tecnologia']
    },
    {
      title: 'proletariado',
      content: `# proletariado\n\nclasse trabalhadora surgida com a [[revolução industrial]].\n\ncriticamente analisada por Marx em relação ao [[capitalismo]].\n\n#história #economia`,
      tags: ['história', 'economia']
    },
  ];

  const allSeeds = [
    ...forte.map(n => ({ ...n, type: 'forte' })),
    ...fraca.map(n => ({ ...n, type: 'fraca' })),
  ];
  for (const n of allSeeds) {
    const id = generateId();
    const now = new Date().toISOString();
    const note = { id, title: n.title, content: n.content, tags: n.tags, created: now, updated: now, type: n.type };
    notes[id] = note;
    await saveNoteToFile(note);
  }
}

// ═══════════════════════════════════════════════════
// NOTE CRUD
// ═══════════════════════════════════════════════════
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function newNote() {
  const id = generateId();
  const now = new Date().toISOString();
  const note = { id, title: 'nova nota', content: '', tags: [], created: now, updated: now, type: 'forte' };
  notes[id] = note;
  saveNoteToFile(note);
  renderSidebar();
  openNote(id);
  updateNoteCount();
  updateGraph();
  setTimeout(() => {
    const t = document.getElementById('note-title-input');
    if (t) { t.focus(); t.select(); }
  }, 50);
}

function openNote(id) {
  if (unsaved && currentNoteId) saveNote(true);
  currentNoteId = id;
  const note = notes[id];
  if (!note) return;

  document.getElementById('empty-state').style.display = 'none';
  const wrap = document.getElementById('editor-wrap');
  wrap.style.display = 'flex';

  document.getElementById('note-title-input').value = note.title;
  document.getElementById('note-editor').value = note.content;
  renderPreview(note.content);
  renderBacklinks(id);
  markUnsaved(false);
  renderSidebar();
  updateTypeToggle(note.type || 'forte');
  highlightActiveNode(id);
  loadVinculos(id);
}

function saveNote(silent = false) {
  if (!currentNoteId) return;
  const note = notes[currentNoteId];
  if (!note) return;
  note.title = document.getElementById('note-title-input').value.trim() || 'nota sem título';
  note.content = document.getElementById('note-editor').value;
  note.tags = extractTags(note.content);
  note.updated = new Date().toISOString();
  saveNoteToFile(note);
  syncNoteToSupabase(note);
  markUnsaved(false);
  renderSidebar();
  updateGraph();
  renderBacklinks(currentNoteId);
  if (sbReady) autoLinkFromContent(note.content);
  if (!silent) showToast('nota salva ✓');
}

function setNoteType(type) {
  if (!currentNoteId || !notes[currentNoteId]) return;
  notes[currentNoteId].type = type;
  saveNoteToFile(notes[currentNoteId]);
  updateTypeToggle(type);
  updateGraph();
  renderSidebar();
  showToast(`nota marcada como ${type}`);
}

function updateTypeToggle(type) {
  const forte = document.getElementById('type-forte');
  const fraca = document.getElementById('type-fraca');
  if (!forte || !fraca) return;
  forte.className = 'type-opt' + (type === 'forte' ? ' selected-forte' : '');
  fraca.className = 'type-opt' + (type === 'fraca' ? ' selected-fraca' : '');
}

function confirmDelete() {
  pendingDeleteId = currentNoteId;
  document.getElementById('modal-overlay').classList.add('open');
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
  pendingDeleteId = null;
}

function deleteNote() {
  if (!pendingDeleteId) return;
  const noteToDelete = notes[pendingDeleteId];
  deleteNoteFile(noteToDelete);
  deleteNoteFromSupabase(pendingDeleteId);
  delete notes[pendingDeleteId];
  if (expandedStrongId === pendingDeleteId) expandedStrongId = null;
  currentNoteId = null;
  markUnsaved(false);
  closeModal();
  renderSidebar();
  updateNoteCount();
  updateGraph();

  const ids = Object.keys(notes);
  if (ids.length > 0) {
    openNote(ids[ids.length - 1]);
  } else {
    document.getElementById('empty-state').style.display = 'flex';
    document.getElementById('editor-wrap').style.display = 'none';
  }
  showToast('nota deletada');
}

// ═══════════════════════════════════════════════════
// EDITOR HANDLERS
// ═══════════════════════════════════════════════════
let graphUpdateTimer = null;

function onTitleChange(v) {
  markUnsaved(true);
  if (currentNoteId && notes[currentNoteId]) {
    notes[currentNoteId].title = v || 'sem título';
    // update sidebar live
    document.querySelectorAll('.note-item').forEach(el => {
      if (el.dataset.id === currentNoteId) {
        const titleEl = el.querySelector('.note-item-title');
        // preserve the dot span
        const dot = titleEl.querySelector('.type-dot');
        titleEl.textContent = v || 'sem título';
        if (dot) titleEl.prepend(dot);
      }
    });
    scheduleGraphUpdate();
  }
}

function onEditorChange(v) {
  markUnsaved(true);
  renderPreview(v);
  if (currentNoteId && notes[currentNoteId]) {
    notes[currentNoteId].content = v;
    scheduleGraphUpdate();
    scheduleAutoCreate(v);
  }
}

function scheduleGraphUpdate() {
  clearTimeout(graphUpdateTimer);
  graphUpdateTimer = setTimeout(() => updateGraph(), 300);
}

let autoCreateTimer = null;
function scheduleAutoCreate(content) {
  clearTimeout(autoCreateTimer);
  autoCreateTimer = setTimeout(() => autoCreateLinkedNotes(content), 600);
}

function autoCreateLinkedNotes(content) {
  const links = extractWikilinks(content);
  const created = [];
  links.forEach(title => {
    const trimmed = title.trim();
    if (trimmed && !findNoteByTitle(trimmed)) {
      const id = generateId();
      const now = new Date().toISOString();
      notes[id] = {
        id,
        title: trimmed,
        content: `# ${trimmed}\n\n`,
        tags: [],
        created: now,
        updated: now,
        type: 'fraca',
      };
      created.push(trimmed);
    }
  });
  if (created.length > 0) {
    created.forEach(title => {
      const n = findNoteByTitle(title);
      if (n) saveNoteToFile(n);
    });
    updateNoteCount();
    renderSidebar();
    updateGraph();
    // re-render preview so broken links become active
    renderPreview(notes[currentNoteId]?.content || '');
    showToast(created.length === 1
      ? `nota "${created[0]}" criada`
      : `${created.length} notas criadas`);
  }
}

function handleEditorKey(e) {
  const ed = document.getElementById('note-editor');

  // Auto-complete [[  ]]
  if (e.key === '[') {
    const pos = ed.selectionStart;
    const before = ed.value.slice(0, pos);
    if (before.endsWith('[')) {
      e.preventDefault();
      const baseStr = before.slice(0, -1); // remove the already-typed [
      const after = ed.value.slice(pos);
      const newVal = baseStr + '[[' + ']]' + after;
      ed.value = newVal;
      const cursor = baseStr.length + 2; // between [[ and ]]
      ed.setSelectionRange(cursor, cursor);
      onEditorChange(ed.value);
    }
    return;
  }

  // Tab = 2 spaces
  if (e.key === 'Tab') {
    e.preventDefault();
    insertAt('  ', '');
  }
}

function markUnsaved(v) {
  unsaved = v;
  const el = document.getElementById('unsaved-indicator');
  if (el) el.style.display = v ? 'flex' : 'none';
}

function insertAt(before, after) {
  const ed = document.getElementById('note-editor');
  if (!ed) return;
  const start = ed.selectionStart;
  const end = ed.selectionEnd;
  const selected = ed.value.slice(start, end);
  const newText = before + selected + after;
  ed.setRangeText(newText, start, end, 'select');
  ed.setSelectionRange(start + before.length, start + before.length + selected.length);
  ed.focus();
  onEditorChange(ed.value);
}

function insertWikilink() {
  const ed = document.getElementById('note-editor');
  const start = ed.selectionStart;
  const end = ed.selectionEnd;
  const selected = ed.value.slice(start, end) || 'nota';
  ed.setRangeText(`[[${selected}]]`, start, end, 'end');
  ed.focus();
  onEditorChange(ed.value);
}

// ═══════════════════════════════════════════════════
// PREVIEW & WIKILINKS
// ═══════════════════════════════════════════════════
function renderPreview(content) {
  const el = document.getElementById('preview-content');
  if (!el) return;

  const processed = content.replace(/\[\[([^\]]+)\]\]/g, (match, name) => {
    const target = findNoteByTitle(name);
    const cls = target ? 'wikilink' : 'wikilink broken';
    const id = target ? target.id : '';
    return `<span class="${cls}" data-note-id="${id}" data-note-title="${name}">${name}</span>`;
  });

  el.innerHTML = marked.parse(processed);

  el.querySelectorAll('.wikilink').forEach(span => {
    span.addEventListener('click', () => {
      const noteId = span.dataset.noteId;
      const noteTitle = span.dataset.noteTitle;
      if (noteId) {
        openNote(noteId);
      } else {
        // create note with that title, inheriting current type default
        const id = generateId();
        const now = new Date().toISOString();
        const newNote = { id, title: noteTitle, content: `# ${noteTitle}\n\n`, tags: [], created: now, updated: now, type: 'fraca' };
        notes[id] = newNote;
        saveNoteToFile(newNote);
        renderSidebar();
        updateNoteCount();
        updateGraph();
        openNote(id);
        showToast(`nota "${noteTitle}" criada`);
      }
    });
  });
}

function renderBacklinks(id) {
  const bar = document.getElementById('backlinks-bar');
  const list = document.getElementById('backlinks-list');
  const note = notes[id];
  if (!note) return;

  const backlinks = findBacklinks(note.title);
  if (backlinks.length === 0) { bar.classList.remove('visible'); return; }
  bar.classList.add('visible');
  list.innerHTML = backlinks.map(n =>
    `<span class="backlink-chip" onclick="openNote('${n.id}')">${n.title}</span>`
  ).join('');
}

function findBacklinks(title) {
  const result = [];
  const pattern = new RegExp(`\\[\\[${escapeRegex(title)}\\]\\]`, 'gi');
  Object.values(notes).forEach(n => {
    if (n.id !== currentNoteId && pattern.test(n.content)) result.push(n);
  });
  return result;
}

function findNoteByTitle(title) {
  return Object.values(notes).find(n => n.title.toLowerCase() === title.toLowerCase()) || null;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractTags(content) {
  const matches = content.match(/#[\w\u00C0-\u024F]+/g) || [];
  return [...new Set(matches.map(t => t.slice(1)))];
}

function extractWikilinks(content) {
  const matches = content.match(/\[\[([^\]]+)\]\]/g) || [];
  return matches.map(m => m.slice(2, -2).trim());
}

// ═══════════════════════════════════════════════════
// SIDEBAR
// ═══════════════════════════════════════════════════
function renderSidebar() {
  const list = document.getElementById('notes-list');
  const empty = document.getElementById('sidebar-empty');

  let filtered = Object.values(notes);
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    filtered = filtered.filter(n =>
      n.title.toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q) ||
      (n.tags || []).some(t => t.includes(q))
    );
  }

  filtered.sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));

  if (filtered.length === 0) {
    empty.style.display = 'flex';
    list.innerHTML = '';
    list.appendChild(empty);
    return;
  }
  empty.style.display = 'none';

  const html = filtered.map(n => {
    const isActive = n.id === currentNoteId ? 'active' : '';
    const preview = n.content.replace(/#+\s*/g, '').replace(/\[\[|\]\]/g, '').slice(0, 80).trim();
    const date = formatDate(n.updated || n.created);
    const type = n.type || 'forte';
    const tagsHtml = (n.tags || []).slice(0, 2).map(t => `<span class="note-tag">#${t}</span>`).join('');
    return `
  <div class="note-item ${isActive}" data-id="${n.id}" onclick="openNote('${n.id}')">
    <div class="note-item-title"><span class="type-dot ${type}"></span>${n.title}</div>
    <div class="note-item-preview">${preview || '—'}</div>
    <div class="note-item-meta">
      <span class="note-item-date">${date}</span>
      ${tagsHtml}
    </div>
  </div>`;
  }).join('');

  list.innerHTML = html;
}

function filterNotes(q) {
  searchQuery = q;
  renderSidebar();
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const diff = Date.now() - d;
  if (diff < 60000) return 'agora';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}min atrás`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h atrás`;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

function updateNoteCount() {
  const n = Object.keys(notes).length;
  document.getElementById('note-count').textContent = `${n} ${n === 1 ? 'nota' : 'notas'}`;
}

// ═══════════════════════════════════════════════════
// GRAPH
// ═══════════════════════════════════════════════════
function buildGraphData() {
  const allNotes = Object.values(notes);

  // Always show forte notes
  const visibleSet = new Set(allNotes.filter(n => (n.type || 'forte') === 'forte').map(n => n.id));

  // If a forte node is expanded, show fraca notes connected to it
  if (expandedStrongId && notes[expandedStrongId]) {
    const strongNote = notes[expandedStrongId];
    const strongLinks = extractWikilinks(strongNote.content).map(t => t.toLowerCase());

    allNotes.forEach(n => {
      if ((n.type || 'forte') === 'fraca') {
        // strong note links to this fraca note
        const linkedByStrong = strongLinks.includes(n.title.toLowerCase());
        // this fraca note links to the strong note
        const fracaLinks = extractWikilinks(n.content).map(t => t.toLowerCase());
        const linksToStrong = fracaLinks.includes(strongNote.title.toLowerCase());
        if (linkedByStrong || linksToStrong) visibleSet.add(n.id);
      }
    });
  }

  const visibleNotes = allNotes.filter(n => visibleSet.has(n.id));

  const nodes = visibleNotes.map(n => {
    const type = n.type || 'forte';
    const backlinksCount = findBacklinks(n.title).length;
    return {
      id: n.id,
      label: n.title,
      type,
      val: type === 'forte' ? (2 + backlinksCount * 0.6) : (1 + backlinksCount * 0.3),
    };
  });

  const links = [];
  const seen = new Set();

  visibleNotes.forEach(n => {
    extractWikilinks(n.content).forEach(title => {
      const target = findNoteByTitle(title);
      if (target && target.id !== n.id && visibleSet.has(target.id)) {
        const key = [n.id, target.id].sort().join('|');
        if (!seen.has(key)) {
          seen.add(key);
          links.push({ source: n.id, target: target.id });
        }
      }
    });
  });

  return { nodes, links };
}

function getColors() {
  const s = getComputedStyle(document.documentElement);
  return {
    forte: '#FF853E',
    fraca: '#0D9E8A',
    active: '#78aeda',
    link: s.getPropertyValue('--border').trim() || '#d7dbe0',
    text: s.getPropertyValue('--text').trim() || '#2b323b',
    bg: s.getPropertyValue('--bg').trim() || '#f5f6f7',
    surface: s.getPropertyValue('--surface').trim() || '#fff',
  };
}

function initGraph() {
  const wrap = document.getElementById('graph-canvas-wrap');
  const c = getColors();
  const data = buildGraphData();

  graphInstance = ForceGraph()(wrap)
    .backgroundColor(c.bg)
    .nodeId('id')
    .nodeLabel('label')
    .nodeVal('val')
    .nodeCanvasObject((node, ctx, scale) => {
      const colors = getColors();
      const isActive = node.id === currentNoteId;
      const isExpanded = node.id === expandedStrongId;
      const isFraca = node.type === 'fraca';
      const r = Math.sqrt(node.val || 1) * (isFraca ? 3 : 4.5) + (isActive ? 2 : 0);

      // draw ring for expanded forte
      if (isExpanded) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 3, 0, 2 * Math.PI);
        ctx.strokeStyle = colors.forte;
        ctx.lineWidth = 1.5 / scale;
        ctx.stroke();
      }

      // node fill
      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
      if (isActive) {
        ctx.fillStyle = colors.active;
      } else if (isFraca) {
        ctx.fillStyle = colors.fraca;
      } else {
        ctx.fillStyle = colors.forte;
      }
      ctx.globalAlpha = isFraca ? 0.8 : 1;
      ctx.fill();
      ctx.globalAlpha = 1;

      // label: always for forte, only when zoomed for fraca
      const showLabel = !isFraca || scale >= 1.5 || isActive;
      if (showLabel) {
        const fontSize = Math.max(8, 10 / scale);
        ctx.font = `${isActive ? 700 : 600} ${fontSize}px Manrope, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = colors.text;
        ctx.fillText(node.label, node.x, node.y + r + 2 / scale);
      }
    })
    .nodeCanvasObjectMode(() => 'replace')
    .linkColor(() => getColors().link)
    .linkWidth(1.2)
    .linkDirectionalParticles(1)
    .linkDirectionalParticleWidth(1.5)
    .onNodeClick(node => {
      const note = notes[node.id];
      if (!note) return;

      if (note.type === 'forte') {
        // toggle expand
        if (expandedStrongId === node.id) {
          expandedStrongId = null;
        } else {
          expandedStrongId = node.id;
        }
        document.getElementById('btn-collapse-graph').style.display =
          expandedStrongId ? 'flex' : 'none';
        updateGraph();
      }

      openNote(node.id);
      showGraphInfo(node.id);
    })
    .onNodeHover(node => {
      document.getElementById('graph-canvas-wrap').style.cursor = node ? 'pointer' : 'grab';
      if (node) showGraphInfo(node.id);
    })
    .onBackgroundClick(() => {
      collapseExpanded();
    })
    .graphData(data);

  observeGraphResize();
}

function updateGraph() {
  if (!graphInstance) return;
  const data = buildGraphData();
  graphInstance.graphData(data);
  graphInstance.backgroundColor(getColors().bg);
}

function highlightActiveNode(id) {
  if (graphInstance) graphInstance.nodeColor(n => n.id);
}

function showGraphInfo(nodeId) {
  const note = notes[nodeId];
  if (!note) return;
  const info = document.getElementById('graph-info');
  info.classList.add('visible');
  document.getElementById('graph-info-title').textContent = note.title;

  const linksCount = extractWikilinks(note.content).length;
  const blinksCount = findBacklinks(note.title).length;
  document.getElementById('graph-info-links').textContent = `${linksCount} conexões`;
  document.getElementById('graph-info-backlinks').textContent = `${blinksCount} backlinks`;

  const typeEl = document.getElementById('graph-info-type');
  const type = note.type || 'forte';
  typeEl.textContent = type;
  typeEl.style.color = type === 'forte' ? 'var(--orange-text)' : 'var(--teal)';

  const hint = document.getElementById('graph-expand-hint');
  hint.style.display = (type === 'forte') ? 'block' : 'none';
}

function collapseExpanded() {
  if (!expandedStrongId) return;
  expandedStrongId = null;
  document.getElementById('btn-collapse-graph').style.display = 'none';
  updateGraph();
}

function recenterGraph() {
  if (graphInstance) graphInstance.zoomToFit(400, 30);
}

function observeGraphResize() {
  const container = document.getElementById('graph-container');
  const ro = new ResizeObserver(() => {
    if (graphInstance && container.clientWidth > 0) {
      graphInstance.width(container.clientWidth).height(container.clientHeight);
    }
  });
  ro.observe(container);
}

function toggleGraph() {
  const panel = document.getElementById('graph-panel');
  graphVisible = !graphVisible;
  panel.classList.toggle('collapsed', !graphVisible);
  if (graphVisible) {
    setTimeout(() => {
      if (graphInstance) {
        const c = document.getElementById('graph-container');
        graphInstance.width(c.clientWidth).height(c.clientHeight);
        graphInstance.zoomToFit(400, 20);
      }
    }, 350);
  }
}

// ═══════════════════════════════════════════════════
// SPLIT MODE
// ═══════════════════════════════════════════════════
function toggleSplit() {
  document.getElementById('editor-pane').style.display = '';
  document.getElementById('preview-pane').style.display = '';
  document.getElementById('btn-split').classList.add('active');
  document.getElementById('btn-preview-only').classList.remove('active');
}

function setPreviewOnly() {
  document.getElementById('editor-pane').style.display = 'none';
  document.getElementById('preview-pane').style.flex = '1';
  document.getElementById('btn-preview-only').classList.add('active');
  document.getElementById('btn-split').classList.remove('active');
}

// ═══════════════════════════════════════════════════
// THEME
// ═══════════════════════════════════════════════════
function toggleTheme() {
  const html = document.documentElement;
  const next = html.dataset.theme === 'dark' ? 'light' : 'dark';
  html.dataset.theme = next;
  localStorage.setItem('kg_theme', next);
  document.getElementById('theme-btn').textContent = next === 'dark' ? '☀' : '☾';
  if (graphInstance) {
    updateGraph();
    setTimeout(() => graphInstance.zoomToFit(400, 20), 100);
  }
}

// ═══════════════════════════════════════════════════
// TOAST
// ═══════════════════════════════════════════════════
let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

// ═══════════════════════════════════════════════════
// RESIZE HANDLE
// ═══════════════════════════════════════════════════
(function () {
  const handle = document.getElementById('resize-handle');
  const panel = document.getElementById('graph-panel');
  let dragging = false, startX = 0, startW = 0;
  handle.addEventListener('mousedown', e => {
    dragging = true;
    startX = e.clientX;
    startW = panel.offsetWidth;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  });
  document.addEventListener('mousemove', e => {
    if (!dragging) return;
    const newW = Math.max(240, Math.min(700, startW + (startX - e.clientX)));
    panel.style.width = newW + 'px';
    if (graphInstance) {
      const c = document.getElementById('graph-container');
      graphInstance.width(c.clientWidth).height(c.clientHeight);
    }
  });
  document.addEventListener('mouseup', () => {
    dragging = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  });
})();

document.getElementById('modal-overlay').addEventListener('click', e => {
  if (e.target === document.getElementById('modal-overlay')) closeModal();
});
document.getElementById('vmodal-overlay').addEventListener('click', e => {
  if (e.target === document.getElementById('vmodal-overlay')) closeVinculoModal();
});
document.getElementById('settings-overlay').addEventListener('click', e => {
  if (e.target === document.getElementById('settings-overlay')) closeSettings();
});

// ═══════════════════════════════════════════════════
// SUPABASE INTEGRATION
// ═══════════════════════════════════════════════════
let sb = null;
let sbReady = false;
let allAulas = [];
let allAulasUnicas = [];
let allExpectativas = [];
let allObjetos = [];
let noteVinculosCache = {}; // { noteId: { aulas: [], aulasUnicas: [], expectativas: [], objetos: [] } }
let currentVinculos = { aulas: [], aulasUnicas: [], expectativas: [], objetos: [] };
let vinculoModalTab = 'aula';

// ── Config ──────────────────────────────────────────
function getSbConfig() {
  return {
    url: SB_URL || localStorage.getItem('sb_url') || '',
    key: SB_KEY || localStorage.getItem('sb_key') || '',
  };
}

function initSupabase() {
  const { url, key } = getSbConfig();
  if (!url || !key) { sbReady = false; return false; }
  try {
    sb = window.supabase.createClient(url, key);
    sbReady = true;
    setSbDot('ok');
    return true;
  } catch (e) {
    sbReady = false;
    setSbDot('err');
    return false;
  }
}

function setSbDot(state) {
  const dot = document.getElementById('sb-status-dot');
  if (!dot) return;
  dot.className = 'id' in dot ? state : '';
  dot.setAttribute('class', state === 'ok' ? 'ok' : state === 'err' ? 'err' : '');
}

// ── Settings modal ───────────────────────────────────
function openSettings() {
  const { url, key } = getSbConfig();
  document.getElementById('sb-url-input').value = url;
  document.getElementById('sb-key-input').value = key;
  document.getElementById('settings-test-result').textContent = '';
  document.getElementById('settings-overlay').classList.add('open');
}

function closeSettings() {
  document.getElementById('settings-overlay').classList.remove('open');
}

function saveSettings() {
  const url = document.getElementById('sb-url-input').value.trim();
  const key = document.getElementById('sb-key-input').value.trim();
  localStorage.setItem('sb_url', url);
  localStorage.setItem('sb_key', key);
  closeSettings();
  if (initSupabase()) {
    loadCatalog();
    if (currentNoteId) loadVinculos(currentNoteId);
    showToast('supabase conectado ✓');
  }
}

async function testConnection() {
  const url = document.getElementById('sb-url-input').value.trim();
  const key = document.getElementById('sb-key-input').value.trim();
  const el = document.getElementById('settings-test-result');
  el.textContent = 'testando...';
  el.className = '';
  try {
    const client = window.supabase.createClient(url, key);
    const { error } = await client.from('aulas').select('id').limit(1);
    if (error) throw error;
    el.textContent = '✓ conexão ok';
    el.className = 'ok';
  } catch (e) {
    el.textContent = '✗ ' + (e.message || 'erro de conexão');
    el.className = 'err';
  }
}

// ── Catalog load ─────────────────────────────────────
async function loadCatalog() {
  if (!sbReady) return;
  try {
    const [{ data: aulas }, { data: aulasUnicas }, { data: exps }, { data: objs }] = await Promise.all([
      sb.from('aulas')
        .select('id, turma_id, codigo, tema, data, periodos')
        .order('data', { ascending: false })
        .limit(500),
      sb.from('aulas_unicas')
        .select('codigo, tema, escola_id, disciplina_id, ano')
        .order('codigo')
        .limit(1000),
      sb.from('expectativas')
        .select('id, descricao, disciplina_id')
        .order('id')
        .limit(500),
      sb.from('kg_objetos_conhecimento')
        .select('id, descricao, expectativa_id, media_nota, disciplina_id')
        .order('id')
        .limit(500),
    ]);
    allAulas = aulas || [];
    allAulasUnicas = aulasUnicas || [];
    allExpectativas = exps || [];
    allObjetos = objs || [];
    fetchAllVinculos(); // Load all links for sidebar
  } catch (e) {
    console.error('loadCatalog', e);
  }
}

async function fetchAllVinculos() {
  if (!sbReady) return;
  try {
    const [{ data: na }, { data: nau }, { data: ne }, { data: no }] = await Promise.all([
      sb.from('kg_note_aulas').select('note_id, aula_id, aulas(codigo, data)'),
      sb.from('kg_note_aulas_unicas').select('note_id, codigo'),
      sb.from('kg_note_expectativas').select('note_id, expectativa_id'),
      sb.from('kg_note_objetos').select('note_id, objeto_id'),
    ]);

    const cache = {};
    const initCache = id => { if (!cache[id]) cache[id] = { aulas: [], aulasUnicas: [], expectativas: [], objetos: [] }; };

    (na || []).forEach(r => {
      initCache(r.note_id);
      if (r.aulas) cache[r.note_id].aulas.push(r.aulas);
    });
    (nau || []).forEach(r => {
      initCache(r.note_id);
      cache[r.note_id].aulasUnicas.push(r.codigo);
    });
    (ne || []).forEach(r => {
      initCache(r.note_id);
      cache[r.note_id].expectativas.push(r.expectativa_id);
    });
    (no || []).forEach(r => {
      initCache(r.note_id);
      cache[r.note_id].objetos.push(r.objeto_id);
    });

    noteVinculosCache = cache;
    renderSidebar();
  } catch (e) { console.error('fetchAllVinculos', e); }
}

// ── Note sync to Supabase ────────────────────────────
async function syncNoteToSupabase(note) {
  if (!sbReady) return;
  try {
    await sb.from('kg_notes').upsert({
      id:         note.id,
      title:      note.title,
      type:       note.type || 'forte',
      content:    note.content,
      tags:       note.tags || [],
      filename:   note._file || null,
      created_at: note.created,
      updated_at: note.updated,
    }, { onConflict: 'id' });
  } catch (e) { console.error('syncNote', e); }
}

async function deleteNoteFromSupabase(noteId) {
  if (!sbReady) return;
  try { await sb.from('kg_notes').delete().eq('id', noteId); } catch (_) {}
}

// ── Vinculos load & render ───────────────────────────
async function loadVinculos(noteId) {
  if (!sbReady || !noteId) {
    currentVinculos = { aulas: [], expectativas: [] };
    renderVinculos();
    return;
  }

  // ensure note exists in supabase
  const note = notes[noteId];
  if (note) await syncNoteToSupabase(note);

  try {
    const [{ data: na }, { data: nau }, { data: ne }, { data: no }] = await Promise.all([
      sb.from('kg_note_aulas')
        .select('aula_id, aulas(id, turma_id, codigo, tema, data)')
        .eq('note_id', noteId),
      sb.from('kg_note_aulas_unicas')
        .select('codigo, aulas_unicas(codigo, tema, escola_id)')
        .eq('note_id', noteId),
      sb.from('kg_note_expectativas')
        .select('expectativa_id, expectativas(id, descricao)')
        .eq('note_id', noteId),
      sb.from('kg_note_objetos')
        .select('objeto_id, kg_objetos_conhecimento(id, descricao, expectativa_id, media_nota)')
        .eq('note_id', noteId),
    ]);
    currentVinculos = {
      aulas: (na || []).map(r => r.aulas).filter(Boolean),
      aulasUnicas: (nau || []).map(r => r.aulas_unicas).filter(Boolean),
      expectativas: (ne || []).map(r => r.expectativas).filter(Boolean),
      objetos: (no || []).map(r => r.kg_objetos_conhecimento).filter(Boolean),
    };
    // Update cache for this note
    noteVinculosCache[noteId] = {
      aulas: currentVinculos.aulas,
      aulasUnicas: (nau || []).map(r => r.codigo),
      expectativas: (ne || []).map(r => r.expectativa_id),
      objetos: (no || []).map(r => r.objeto_id),
    };
    renderSidebar();
  } catch (e) {
    console.error('loadVinculos', e);
    currentVinculos = { aulas: [], expectativas: [], objetos: [] };
  }
  renderVinculos();
}

function renderVinculos() {
  const bar = document.getElementById('vinculos-bar');
  if (!currentNoteId) { bar.classList.remove('visible'); return; }
  bar.classList.add('visible');

  // If not ready, we still show the bar but with the setup hint inside it
  const setupHint = document.getElementById('sb-setup-hint');
  if (!sbReady) {
    if (!setupHint) {
      const hintDiv = document.createElement('div');
      hintDiv.id = 'sb-setup-hint';
      hintDiv.style.padding = '0.5rem 0';
      hintDiv.innerHTML = `supabase não configurado — <a onclick="openSettings()" style="color:var(--orange-text);cursor:pointer;text-decoration:underline;text-decoration-style:dotted">configurar agora</a> para habilitar vínculos`;
      bar.prepend(hintDiv);
    }
  } else if (setupHint) {
    setupHint.remove();
  }

  // aulas chips
  const aulaChips = document.getElementById('vchips-aulas');
  aulaChips.innerHTML = currentVinculos.aulas.map(a => {
    const label = [a.turma_id, a.codigo, a.tema].filter(Boolean).join(' · ');
    return `<span class="vchip aula" title="${label}">
      <span style="overflow:hidden;text-overflow:ellipsis;max-width:26rem">${label}</span>
      <span class="vchip-x" onclick="removeVinculo('aula','${a.id}')">×</span>
    </span>`;
  }).join('');

  // aulas unicas chips
  const aulaUnicaChips = document.getElementById('vchips-aulas-unicas');
  aulaUnicaChips.innerHTML = currentVinculos.aulasUnicas.map(a => {
    const label = `[${a.codigo}] ${a.tema || ''}`;
    return `<span class="vchip aula-unica" title="${label}" style="background:var(--orange);color:white;border-color:var(--orange-text)">
      <span style="overflow:hidden;text-overflow:ellipsis;max-width:26rem">${label}</span>
      <span class="vchip-x" onclick="removeVinculo('aula_unica','${a.codigo}')">×</span>
    </span>`;
  }).join('');

  // expectativas chips
  const expChips = document.getElementById('vchips-exp');
  expChips.innerHTML = currentVinculos.expectativas.map(e => {
    const label = (e.id || '') + ' · ' + (e.descricao || '').slice(0, 60);
    return `<span class="vchip expectativa" title="${e.descricao || ''}">
      <span style="overflow:hidden;text-overflow:ellipsis;max-width:26rem">${label}</span>
      <span class="vchip-x" onclick="removeVinculo('expectativa', '${e.id}')">×</span>
    </span>`;
  }).join('');

  // objetos chips
  const objChips = document.getElementById('vchips-objetos');
  objChips.innerHTML = currentVinculos.objetos.map(o => {
    const grade = o.media_nota ? `<span class="vchip-grade" style="background:var(--accent);color:white;padding:0.1rem 0.4rem;border-radius:4px;margin-right:0.4rem;font-size:0.9rem">${o.media_nota}</span>` : '';
    const label = o.id + (o.descricao ? ' · ' + o.descricao.slice(0, 60) : '');
    return `<span class="vchip objeto" title="${o.descricao || ''}" style="background:var(--surface2);border-color:var(--border);color:var(--text)">
      ${grade}
      <span style="overflow:hidden;text-overflow:ellipsis;max-width:26rem">${label}</span>
      <span class="vchip-x" onclick="removeVinculo('objeto', '${o.id}')">×</span>
    </span>`;
  }).join('');

  // sb status dot
  setSbDot(sbReady ? 'ok' : '');
}

// ── Add / remove vinculos ────────────────────────────
async function addVinculo(type, id, silent = false) {
  if (!sbReady || !currentNoteId) return;
  try {
    if (type === 'aula') {
      await sb.from('kg_note_aulas').upsert(
        { note_id: currentNoteId, aula_id: parseInt(id) },
        { onConflict: 'note_id,aula_id' }
      );
    } else if (type === 'aula_unica') {
      await sb.from('kg_note_aulas_unicas').upsert(
        { note_id: currentNoteId, codigo: id },
        { onConflict: 'note_id,codigo' }
      );
    } else if (type === 'expectativa') {
      await sb.from('kg_note_expectativas').upsert(
        { note_id: currentNoteId, expectativa_id: id },
        { onConflict: 'note_id,expectativa_id' }
      );
    } else {
      await sb.from('kg_note_objetos').upsert(
        { note_id: currentNoteId, objeto_id: id },
        { onConflict: 'note_id,objeto_id' }
      );
    }
    await loadVinculos(currentNoteId);
    renderVinculoList(document.getElementById('vmodal-search')?.value || '');
    if (!silent) showToast(`${type} vinculado com sucesso`);
  } catch (e) { 
    console.error('addVinculo', e); 
    if (!silent) showToast(`erro ao vincular ${type}: ${e.message}`);
  }
}

async function autoLinkFromContent(content) {
  if (!sbReady || !currentNoteId || !content) return;

  // 1. EXTRAIR CÓDIGOS DE AULA [YYYY-NNN]
  const aulaMatches = content.match(/\[(\d{4}-\d{3})\]/g);
  if (aulaMatches) {
    for (const match of aulaMatches) {
      const code = match.slice(1, -1); // remove [ ]
      const aula = allAulas.find(a => a.codigo === code);
      if (aula) {
        const alreadyLinked = currentVinculos.aulas.some(a => a.id === aula.id);
        if (!alreadyLinked) await addVinculo('aula', aula.id, true);
      } else {
        const mestre = allAulasUnicas.find(a => a.codigo === code);
        if (mestre) {
          const alreadyLinked = currentVinculos.aulasUnicas.some(a => a.codigo === code);
          if (!alreadyLinked) await addVinculo('aula_unica', code, true);
        }
      }
    }
  }

  // 2. EXTRAIR EXPECTATIVAS BNCC (Ex: EF09GE05)
  // Padrão: 2 letras, 2 números, 2 letras, 2 números
  const expMatches = content.match(/[A-Z]{2}\d{2}[A-Z]{2}\d{2}/g);
  if (expMatches) {
    for (const code of expMatches) {
      const exp = allExpectativas.find(e => e.id === code);
      if (exp) {
        const alreadyLinked = currentVinculos.expectativas.some(e => e.id === exp.id);
        if (!alreadyLinked) await addVinculo('expectativa', exp.id, true);
      }
    }
  }
}

async function removeVinculo(type, id) {
  if (!sbReady || !currentNoteId) return;
  try {
    if (type === 'aula') {
      await sb.from('kg_note_aulas')
        .delete()
        .eq('note_id', currentNoteId)
        .eq('aula_id', parseInt(id));
    } else if (type === 'aula_unica') {
      await sb.from('kg_note_aulas_unicas')
        .delete()
        .eq('note_id', currentNoteId)
        .eq('codigo', id);
    } else if (type === 'expectativa') {
      await sb.from('kg_note_expectativas')
        .delete()
        .eq('note_id', currentNoteId)
        .eq('expectativa_id', id);
    } else {
      await sb.from('kg_note_objetos')
        .delete()
        .eq('note_id', currentNoteId)
        .eq('objeto_id', id);
    }
    await loadVinculos(currentNoteId);
    renderVinculoList(document.getElementById('vmodal-search')?.value || '');
  } catch (e) { console.error('removeVinculo', e); }
}

// ── Vinculos modal ───────────────────────────────────
function openVinculoModal(type) {
  if (!sbReady) { openSettings(); return; }
  vinculoModalTab = type;
  document.getElementById('vmodal-title').textContent =
    type === 'aula' ? 'vincular aulas específicas' : type === 'aula-unica' ? 'vincular aulas únicas (master)' : type === 'expectativa' ? 'vincular expectativas' : 'vincular objetos';
  document.getElementById('vtab-aula').classList.toggle('active', type === 'aula');
  document.getElementById('vtab-aula-unica').classList.toggle('active', type === 'aula-unica');
  document.getElementById('vtab-expectativa').classList.toggle('active', type === 'expectativa');
  document.getElementById('vtab-objeto').classList.toggle('active', type === 'objeto');
  document.getElementById('vmodal-search').value = '';
  document.getElementById('vnew-form').classList.remove('open');
  renderVinculoList('');
  renderNewForm();
  document.getElementById('vmodal-overlay').classList.add('open');
}

function closeVinculoModal() {
  document.getElementById('vmodal-overlay').classList.remove('open');
}

function switchVinculoTab(type) {
  vinculoModalTab = type;
  document.getElementById('vtab-aula').classList.toggle('active', type === 'aula');
  document.getElementById('vtab-aula-unica').classList.toggle('active', type === 'aula-unica');
  document.getElementById('vtab-expectativa').classList.toggle('active', type === 'expectativa');
  document.getElementById('vtab-objeto').classList.toggle('active', type === 'objeto');
  document.getElementById('vmodal-title').textContent =
    type === 'aula' ? 'vincular aulas específicas' : type === 'aula-unica' ? 'vincular aulas únicas (master)' : type === 'expectativa' ? 'vincular expectativas' : 'vincular objetos';
  document.getElementById('vmodal-search').value = '';
  document.getElementById('vnew-form').classList.remove('open');
  renderVinculoList('');
  renderNewForm();
}

function renderVinculoList(query) {
  const q = (query || '').toLowerCase();
  const list = document.getElementById('vmodal-list');
  const linkedIds = vinculoModalTab === 'aula'
    ? new Set(currentVinculos.aulas.map(a => String(a.id)))
    : vinculoModalTab === 'aula-unica'
    ? new Set(currentVinculos.aulasUnicas.map(a => a.codigo))
    : vinculoModalTab === 'expectativa'
    ? new Set(currentVinculos.expectativas.map(e => e.id))
    : new Set(currentVinculos.objetos.map(o => o.id));

  const items = vinculoModalTab === 'aula'
    ? allAulas.filter(a => {
        const text = [a.turma_id, a.codigo, a.tema, a.data].join(' ').toLowerCase();
        return !q || text.includes(q);
      })
    : vinculoModalTab === 'aula-unica'
    ? allAulasUnicas.filter(a => {
        const text = [a.codigo, a.tema].join(' ').toLowerCase();
        return !q || text.includes(q);
      })
    : vinculoModalTab === 'expectativa'
    ? allExpectativas.filter(e => {
        const text = [e.id, e.descricao].join(' ').toLowerCase();
        return !q || text.includes(q);
      })
    : allObjetos.filter(o => {
        const text = [o.id, o.descricao].join(' ').toLowerCase();
        return !q || text.includes(q);
      });

  if (items.length === 0) {
    list.innerHTML = '<div style="padding:2rem;text-align:center;color:var(--text-muted);font-size:1.1rem">nenhum resultado</div>';
    return;
  }

  list.innerHTML = items.map(item => {
    const id = String(item.id);
    const linked = linkedIds.has(id);
    if (vinculoModalTab === 'aula') {
      const codePart = item.codigo ? `<span style="color:var(--orange-text);font-weight:800;margin-right:0.6rem">[${item.codigo}]</span>` : '';
      const title = [item.turma_id, item.tema].filter(Boolean).join(' · ');
      const sub = item.data || '';
      return `<div class="vitem${linked ? ' linked' : ''}" onclick="toggleVinculo('aula','${item.id}')">
        <div class="vitem-check">${linked ? '✓' : ''}</div>
        <div class="vitem-text">
          <div class="vitem-title">${codePart}${title}</div>
          ${sub ? `<div class="vitem-sub">${sub}</div>` : ''}
        </div>
      </div>`;
    } else if (vinculoModalTab === 'aula-unica') {
      const codePart = `<span style="color:var(--orange-text);font-weight:800;margin-right:0.6rem">[${item.codigo}]</span>`;
      return `<div class="vitem${linked ? ' linked' : ''}" onclick="toggleVinculo('aula_unica','${item.codigo}')">
        <div class="vitem-check">${linked ? '✓' : ''}</div>
        <div class="vitem-text">
          <div class="vitem-title">${codePart}${item.tema || ''}</div>
          <div class="vitem-sub">${item.escola_id || ''} ${item.ano ? '· ' + item.ano : ''}</div>
        </div>
      </div>`;
    } else if (vinculoModalTab === 'expectativa') {
      return `<div class="vitem${linked ? ' linked' : ''}" onclick="toggleVinculo('expectativa','${item.id}')">
        <div class="vitem-check">${linked ? '✓' : ''}</div>
        <div class="vitem-text">
          <div class="vitem-title">${item.id}</div>
          <div class="vitem-sub">${item.descricao || ''}</div>
        </div>
      </div>`;
    } else {
      const grade = item.media_nota ? `<span style="float:right;background:var(--accent);color:white;padding:0.2rem 0.5rem;border-radius:4px;font-size:0.9rem">Média: ${item.media_nota}</span>` : '';
      const expPart = item.expectativa_id ? `<span style="color:var(--orange-text);font-weight:700;margin-right:0.6rem">[${item.expectativa_id}]</span>` : '';
      return `<div class="vitem${linked ? ' linked' : ''}" onclick="toggleVinculo('objeto','${item.id}')">
        <div class="vitem-check">${linked ? '✓' : ''}</div>
        <div class="vitem-text">
          <div class="vitem-title">${grade}${expPart}${item.id}</div>
          <div class="vitem-sub">${item.descricao || ''}</div>
        </div>
      </div>`;
    }
  }).join('');
}

async function toggleVinculo(type, id) {
  const linkedIds = type === 'aula'
    ? new Set(currentVinculos.aulas.map(a => String(a.id)))
    : type === 'aula_unica'
    ? new Set(currentVinculos.aulasUnicas.map(a => a.codigo))
    : type === 'expectativa'
    ? new Set(currentVinculos.expectativas.map(e => e.id))
    : new Set(currentVinculos.objetos.map(o => o.id));
  if (linkedIds.has(String(id))) {
    await removeVinculo(type, id);
  } else {
    await addVinculo(type, id);
  }
}

function toggleNewForm() {
  document.getElementById('vnew-form').classList.toggle('open');
}

function renderNewForm() {
  const form = document.getElementById('vnew-form');
  if (vinculoModalTab === 'aula') {
    form.innerHTML = `
      <div class="vnew-row">
        <input class="vnew-input short" id="vnew-turma" placeholder="turma (ex: 9A)">
        <input class="vnew-input short" id="vnew-numero" placeholder="nº" type="number">
        <input class="vnew-input" id="vnew-tema" placeholder="tema da aula">
      </div>
      <div class="vnew-row">
        <input class="vnew-input short" id="vnew-data" type="date">
        <input class="vnew-input" id="vnew-codigo" placeholder="código (opcional)">
        <button class="tbtn primary" onclick="createAula()" style="height:3.2rem;padding:0 1.4rem;font-size:1.1rem">criar e vincular</button>
      </div>`;
  } else if (vinculoModalTab === 'aula-unica') {
    form.innerHTML = `
      <div class="vnew-row">
        <input class="vnew-input short" id="vnew-master-codigo" placeholder="código (ex: ge09au101)">
        <input class="vnew-input" id="vnew-master-tema" placeholder="tema do modelo">
      </div>
      <div class="vnew-row">
        <input class="vnew-input short" id="vnew-master-escola" placeholder="escola">
        <input class="vnew-input short" id="vnew-master-ano" placeholder="ano">
        <button class="tbtn primary" onclick="createAulaUnica()" style="height:3.2rem;padding:0 1.4rem;font-size:1.1rem">criar master</button>
      </div>`;
  } else if (vinculoModalTab === 'expectativa') {
    form.innerHTML = `
      <div class="vnew-row">
        <input class="vnew-input short" id="vnew-codigo-exp" placeholder="código (ex: EF09GE05)">
        <input class="vnew-input" id="vnew-desc-exp" placeholder="descrição da expectativa">
      </div>
      <div class="vnew-row">
        <input class="vnew-input short" id="vnew-disciplina" placeholder="disciplina">
        <button class="tbtn primary" onclick="createExpectativa()" style="height:3.2rem;padding:0 1.4rem;font-size:1.1rem">criar e vincular</button>
      </div>`;
  } else {
    form.innerHTML = `
      <div class="vnew-row">
        <input class="vnew-input" id="vnew-nome-obj" placeholder="nome do objeto (ex: Urbanização)">
        <input class="vnew-input short" id="vnew-exp-obj" placeholder="BNCC (ex: EF09GE01)">
      </div>
      <div class="vnew-row">
        <input class="vnew-input" id="vnew-desc-obj" placeholder="descrição (opcional)">
        <button class="tbtn primary" onclick="createObjeto()" style="height:3.2rem;padding:0 1.4rem;font-size:1.1rem">criar e vincular</button>
      </div>`;
  }
}

async function createAula() {
  const turma = document.getElementById('vnew-turma')?.value.trim();
  const numero = parseInt(document.getElementById('vnew-numero')?.value) || null;
  const tema = document.getElementById('vnew-tema')?.value.trim();
  const data = document.getElementById('vnew-data')?.value || null;
  const codigo = document.getElementById('vnew-codigo')?.value.trim() || null;
  if (!turma || !tema) { showToast('preencha turma e tema'); return; }
  try {
    const { data: row, error } = await sb.from('aulas').insert({
      turma_id: turma, numero, tema, data, codigo,
      disciplina_id: 'geo', escola_id: 'default',
    }).select().single();
    if (error) throw error;
    allAulas.unshift(row);
    await addVinculo('aula', row.id);
    document.getElementById('vnew-form').classList.remove('open');
    showToast(`aula "${tema}" criada e vinculada`);
  } catch (e) { showToast('erro: ' + e.message); }
}

async function createAulaUnica() {
  const codigo = document.getElementById('vnew-master-codigo')?.value.trim();
  const tema = document.getElementById('vnew-master-tema')?.value.trim();
  const escola = document.getElementById('vnew-master-escola')?.value.trim();
  const ano = document.getElementById('vnew-master-ano')?.value.trim();
  if (!codigo || !tema) { showToast('preencha código e tema'); return; }
  try {
    const { data: row, error } = await sb.from('aulas_unicas').insert({
      codigo, tema, escola_id: escola || 'default', ano, disciplina_id: 'geo'
    }).select().single();
    if (error) throw error;
    allAulasUnicas.unshift(row);
    await addVinculo('aula_unica', row.codigo);
    document.getElementById('vnew-form').classList.remove('open');
    showToast(`aula master [${codigo}] criada`);
  } catch (e) { showToast('erro: ' + e.message); }
}

async function createExpectativa() {
  const codigo = document.getElementById('vnew-codigo-exp')?.value.trim();
  const descricao = document.getElementById('vnew-desc-exp')?.value.trim();
  const disciplina = document.getElementById('vnew-disciplina')?.value.trim() || 'geo';
  if (!codigo || !descricao) { showToast('preencha código e descrição'); return; }
  try {
    const { data: row, error } = await sb.from('expectativas')
      .insert({ id: codigo, descricao, disciplina_id: disciplina })
      .select().single();
    if (error) throw error;
    allExpectativas.push(row);
    allExpectativas.sort((a, b) => a.id.localeCompare(b.id));
    await addVinculo('expectativa', row.id);
    document.getElementById('vnew-form').classList.remove('open');
    showToast(`expectativa "${codigo}" criada e vinculada`);
  } catch (e) { showToast('erro: ' + e.message); }
}

async function createObjeto() {
  const id = document.getElementById('vnew-nome-obj')?.value.trim();
  const expectativa_id = document.getElementById('vnew-exp-obj')?.value.trim() || null;
  const descricao = document.getElementById('vnew-desc-obj')?.value.trim() || null;
  if (!id) { showToast('preencha o nome do objeto'); return; }
  try {
    const { data: row, error } = await sb.from('kg_objetos_conhecimento')
      .insert({ id, expectativa_id, descricao, disciplina_id: 'geo' })
      .select().single();
    if (error) throw error;
    allObjetos.push(row);
    allObjetos.sort((a, b) => a.id.localeCompare(b.id));
    await addVinculo('objeto', row.id);
    document.getElementById('vnew-form').classList.remove('open');
    showToast(`objeto "${id}" criado e vinculado`);
  } catch (e) { showToast('erro: ' + e.message); }
}

async function harvestObjetos() {
  if (!sbReady || allAulas.length === 0) return;
  const raw = allAulas.map(a => (a.tema || '') + ' ; ' + (a.objetos || '')).join(' ; ');
  const items = [...new Set(raw.split(/[;,\n]+/).map(s => s.trim().toLowerCase()).filter(s => s.length > 3))];
  
  showToast(`colhendo ${items.length} objetos das aulas...`);
  
  for (const item of items) {
    try {
      await sb.from('kg_objetos_conhecimento').upsert({ id: item, disciplina_id: 'geo' }, { onConflict: 'id' });
    } catch (e) {}
  }
  await loadCatalog();
  showToast('catálogo de objetos atualizado ✓');
}

init();
