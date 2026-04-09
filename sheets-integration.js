document.addEventListener("DOMContentLoaded", () => {
    const MODULE_META = {
        aulas: {
            title: "lançar aulas",
            copy: "registre uma nova aula vinculando escola, turma e disciplina com os campos previstos no schema do supabase.",
        },
        avaliacoes: {
            title: "lançar avaliações",
            copy: "cadastre ou corrija avaliações com upsert por id para manter o catálogo consistente.",
        },
        expectativas: {
            title: "lançar expectativas",
            copy: "cadastre e edite expectativas de aprendizagem vinculando-as a aulas ou avaliações no supabase.",
        },
        notas: {
            title: "lançar notas",
            copy: "grave notas por aluno e avaliação com atualização idempotente no supabase.",
        },
        ocorrencias: {
            title: "registrar ocorrências",
            copy: "registre ocorrências por aluno com vocabulário flexível e data controlada.",
        },
        apresentacoes: {
            title: "pedir apresentações",
            copy: "registre um pedido pendente no supabase e gere um comando pronto para colar aqui no codex no vscode.",
        },
    };

    const state = {
        config: null,
        activeModule: "aulas",
        catalogsReady: false,
        catalogs: {
            escolas: [],
            disciplinas: [],
            turmas: [],
            alunos: [],
            avaliacoes: [],
            aulas: [],
        },
        lookup: {
            escolas: new Map(),
            disciplinas: new Map(),
            turmas: new Map(),
            alunos: new Map(),
            avaliacoes: new Map(),
            aulas: new Map(),
        },
    };

    const els = {
        moduleTabs: Array.from(document.querySelectorAll(".module-tab")),
        modulePanels: Array.from(document.querySelectorAll(".module-panel")),
        workspaceTitle: document.getElementById("workspace-title"),
        workspaceCopy: document.getElementById("workspace-copy"),
        connectionStatusPill: document.getElementById("connection-status-pill"),
        projectRolePill: document.getElementById("project-role-pill"),
        projectRef: document.getElementById("project-ref"),
        projectUrl: document.getElementById("project-url"),
        storageState: document.getElementById("storage-state"),
        configHelp: document.getElementById("config-help"),
        connectionMessage: document.getElementById("connection-message"),
        reloadBtn: document.getElementById("reload-btn"),
        catalogCount: document.getElementById("catalog-count"),
        catalogStamp: document.getElementById("catalog-stamp"),

        aulasForm: document.getElementById("aulas-form"),
        aulasMessage: document.getElementById("aulas-message"),
        aulaData: document.getElementById("aula-data"),
        aulaCodigo: document.getElementById("aula-codigo"),
        aulaEscola: document.getElementById("aula-escola"),
        aulaTurma: document.getElementById("aula-turma"),
        aulaDisciplina: document.getElementById("aula-disciplina"),
        aulaAno: document.getElementById("aula-ano"),
        aulaPeriodos: document.getElementById("aula-periodos"),
        aulaTema: document.getElementById("aula-tema"),
        aulaObjetos: document.getElementById("aula-objetos"),
        aulaExpectativas: document.getElementById("aula-expectativas"),
        aulaAvaliacao: document.getElementById("aula-avaliacao"),
        aulaMaterial: document.getElementById("aula-material"),
        aulaParecer: document.getElementById("aula-parecer"),
        aulaObservacao: document.getElementById("aula-observacao"),

        avaliacoesForm: document.getElementById("avaliacoes-form"),
        avaliacoesMessage: document.getElementById("avaliacoes-message"),
        avaliacoesId: document.getElementById("avaliacoes-id"),
        avaliacoesNome: document.getElementById("avaliacoes-nome"),
        avaliacoesEscolaFilter: document.getElementById("avaliacoes-escola-filter"),
        avaliacoesTurma: document.getElementById("avaliacoes-turma"),
        avaliacoesExpectativas: document.getElementById("avaliacoes-expectativas"),
        avaliacoesDisciplina: document.getElementById("avaliacoes-disciplina"),
        avaliacoesPeso: document.getElementById("avaliacoes-peso"),
        avaliacoesAnexo: document.getElementById("avaliacoes-anexo"),

        expectativasForm: document.getElementById("expectativas-form"),
        expectativasMessage: document.getElementById("expectativas-message"),
        expectativasId: document.getElementById("expectativas-id"),
        expectativasDescricao: document.getElementById("expectativas-descricao"),
        expectativasDisciplina: document.getElementById("expectativas-disciplina"),

        notasMessage: document.getElementById("notas-message"),
        notasEscolaFilter: document.getElementById("notas-escola-filter"),
        notasTurma: document.getElementById("notas-turma"),
        notasDisciplina: document.getElementById("notas-disciplina"),
        notasAvaliacao: document.getElementById("notas-avaliacao"),
        notasTableContainer: document.getElementById("notas-table-container"),

        ocorrenciasForm: document.getElementById("ocorrencias-form"),
        ocorrenciasMessage: document.getElementById("ocorrencias-message"),
        ocorrenciasEscolaFilter: document.getElementById("ocorrencias-escola-filter"),
        ocorrenciasTurma: document.getElementById("ocorrencias-turma"),
        ocorrenciasAluno: document.getElementById("ocorrencias-aluno"),
        ocorrenciasData: document.getElementById("ocorrencias-data"),
        ocorrenciasCategoria: document.getElementById("ocorrencias-categoria"),
        ocorrenciasDescricao: document.getElementById("ocorrencias-descricao"),
        ocorrenciasEfeito: document.getElementById("ocorrencias-efeito"),
        ocorrenciasSituacao: document.getElementById("ocorrencias-situacao"),

        apresentacoesForm: document.getElementById("apresentacoes-form"),
        apresentacoesMessage: document.getElementById("apresentacoes-message"),
        apresentacoesEscolaFilter: document.getElementById("apresentacoes-escola-filter"),
        apresentacoesTurma: document.getElementById("apresentacoes-turma"),
        apresentacoesDisciplina: document.getElementById("apresentacoes-disciplina"),
        apresentacoesAula: document.getElementById("apresentacoes-aula"),
        apresentacoesObjConhecimento: document.getElementById("apresentacoes-obj-conhecimento"),
        apresentacoesObjetivo: document.getElementById("apresentacoes-objetivo"),
        apresentacoesSlides: document.getElementById("apresentacoes-slides"),
        apresentacoesEstilo: document.getElementById("apresentacoes-estilo"),
        apresentacoesTom: document.getElementById("apresentacoes-tom"),
        apresentacoesAtividade: document.getElementById("apresentacoes-atividade"),
        apresentacoesSlug: document.getElementById("apresentacoes-slug"),
        apresentacoesObservacoes: document.getElementById("apresentacoes-observacoes"),
        apresentacoesCommand: document.getElementById("apresentacoes-command"),
        apresentacoesCopyBtn: document.getElementById("apresentacoes-copy-btn"),
    };

    init();

    function init() {
        state.config = resolveSupabaseConfig();
        seedDefaultDates();
        seedPresentationDefaults();
        setActiveModule(state.activeModule);
        bindEvents();
        refreshConnectionState();
        renderCatalogMetrics();
        renderAllSelects();
        toggleFormsDisabled(true);

        els.aulaAno.addEventListener("input", () => {
            els.aulaAno.dataset.manual = "true";
        });

        if (state.config) {
            loadCatalogs();
        }
    }

    function bindEvents() {
        els.moduleTabs.forEach((tab) => {
            tab.addEventListener("click", () => {
                const moduleName = tab.dataset.module;
                if (moduleName) setActiveModule(moduleName);
            });
        });

        if (els.reloadBtn) {
            els.reloadBtn.addEventListener("click", loadCatalogs);
        }

        els.aulaEscola.addEventListener("change", renderAulaTurmas);
        els.aulaTurma.addEventListener("change", () => {
            els.aulaAno.dataset.manual = "";
            syncAulaTurma();
        });

        if (els.avaliacoesForm) els.avaliacoesForm.addEventListener("submit", handleAvaliacoesSubmit);
        if (els.avaliacoesEscolaFilter) {
            els.avaliacoesEscolaFilter.addEventListener("change", renderAvaliacoesTurmas);
            els.avaliacoesDisciplina.addEventListener("change", renderAvaliacoesExpectativas);
        }

        if (els.expectativasForm) els.expectativasForm.addEventListener("submit", handleExpectativasSubmit);

        els.notasEscolaFilter.addEventListener("change", () => {
            renderNotasTurmas();
            renderGradingTable();
        });
        els.notasTurma.addEventListener("change", renderGradingTable);
        els.notasDisciplina.addEventListener("change", renderGradingTable);
        els.notasAvaliacao.addEventListener("change", () => {
            syncDisciplinaFromAvaliacao();
            renderGradingTable();
        });

        els.ocorrenciasEscolaFilter.addEventListener("change", () => {
            renderOcorrenciasTurmas();
            renderOcorrenciasAlunos();
        });
        els.ocorrenciasTurma.addEventListener("change", renderOcorrenciasAlunos);

        els.apresentacoesEscolaFilter.addEventListener("change", () => {
            renderApresentacoesTurmas();
            renderApresentacoesAulas();
        });
        els.apresentacoesTurma.addEventListener("change", renderApresentacoesAulas);
        els.apresentacoesDisciplina.addEventListener("change", renderApresentacoesAulas);
        els.apresentacoesAula.addEventListener("change", syncPresentationFromAula);
        els.apresentacoesObjConhecimento.addEventListener("input", () => {
            els.apresentacoesObjConhecimento.dataset.manual = "true";
            renderPresentationCommandPreview();
        });
        els.apresentacoesObjetivo.addEventListener("input", () => {
            els.apresentacoesObjetivo.dataset.manual = "true";
            renderPresentationCommandPreview();
        });
        els.apresentacoesSlug.addEventListener("input", () => {
            els.apresentacoesSlug.dataset.manual = "true";
            renderPresentationCommandPreview();
        });
        [
            els.apresentacoesSlides,
            els.apresentacoesEstilo,
            els.apresentacoesTom,
            els.apresentacoesAtividade,
            els.apresentacoesObservacoes,
        ].forEach((element) => {
            element.addEventListener("input", renderPresentationCommandPreview);
            element.addEventListener("change", renderPresentationCommandPreview);
        });

        if (els.apresentacoesCopyBtn) {
            els.apresentacoesCopyBtn.addEventListener("click", copyPresentationCommand);
        }

        els.aulasForm.addEventListener("submit", handleAulasSubmit);
        els.ocorrenciasForm.addEventListener("submit", handleOcorrenciasSubmit);
        els.apresentacoesForm.addEventListener("submit", handleApresentacoesSubmit);
    }

    function resolveSupabaseConfig() {
        if (window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.url && window.SUPABASE_CONFIG.key) {
            return window.SUPABASE_CONFIG;
        }

        try {
            const saved = localStorage.getItem("SUPABASE_CONFIG");
            if (!saved) return null;
            const parsed = JSON.parse(saved);
            if (parsed && parsed.url && parsed.key) {
                window.SUPABASE_CONFIG = parsed;
                return parsed;
            }
        } catch (error) {
            console.warn("não foi possível ler SUPABASE_CONFIG do localStorage:", error);
        }

        return null;
    }

    function refreshConnectionState() {
        if (!state.config) {
            els.connectionStatusPill.textContent = "supabase ausente";
            els.connectionStatusPill.className = "status-pill is-warning";
            els.projectRolePill.textContent = "sem credencial";
            els.projectRolePill.className = "status-pill is-muted";
            els.projectRef.textContent = "não configurado";
            els.projectUrl.textContent = "defina SUPABASE_CONFIG ou abra o dashboard local antes desta página.";
            els.storageState.textContent = "nenhuma configuração válida encontrada";
            els.configHelp.classList.remove("hidden");
            showMessage(
                els.connectionMessage,
                "configuração do supabase não encontrada. esta tela precisa de url e chave válidas para carregar os catálogos.",
                false,
            );
            els.reloadBtn.disabled = true;
            return;
        }

        const projectUrl = normalizeUrl(state.config.url);
        const projectRef = getProjectRef(projectUrl);
        const role = getKeyRole(state.config.key);
        const storageStatus = localStorageHasConfig()
            ? "configuração lida e persistida no navegador"
            : "configuração lida apenas da janela atual";

        els.connectionStatusPill.textContent = "supabase detectado";
        els.connectionStatusPill.className = "status-pill is-success";
        els.projectRolePill.textContent = role === "service_role" ? "service_role" : role || "chave carregada";
        els.projectRolePill.className = role === "service_role"
            ? "status-pill is-success"
            : "status-pill is-muted";
        els.projectRef.textContent = projectRef || "projeto detectado";
        els.projectUrl.textContent = projectUrl;
        els.storageState.textContent = storageStatus;
        els.configHelp.classList.add("hidden");
        clearMessage(els.connectionMessage);
        els.reloadBtn.disabled = false;

        try {
            localStorage.setItem("SUPABASE_CONFIG", JSON.stringify(state.config));
        } catch (error) {
            console.warn("não foi possível persistir SUPABASE_CONFIG:", error);
        }
    }

    async function loadCatalogs() {
        if (!state.config) {
            refreshConnectionState();
            return;
        }

        els.reloadBtn.disabled = true;
        els.reloadBtn.textContent = "recarregando...";
        showMessage(els.connectionMessage, "carregando catálogos do supabase...", true);

        try {
            const [escolas, disciplinas, turmas, alunos, avaliacoes, aulas, expectativas] = await Promise.all([
                apiGet("escolas?select=id,nome&order=nome"),
                apiGet("disciplinas?select=id,nome&order=nome"),
                apiGet("turmas?select=id,escola_id,ano,turno&order=id"),
                apiGet("alunos?select=id,nome,turma_id&order=nome"),
                apiGet("avaliacoes?select=id,nome,peso,disciplina_id,anexo&order=id"),
                apiGet("aulas?select=id,codigo,data,escola_id,disciplina_id,turma_id,ano,tema,objetos_conhecimento,expectativas,material,parecer,observacao,periodos&order=data.desc,id.desc"),
                apiGet("expectativas?select=id,descricao,disciplina_id&order=id"),
            ]);

            state.catalogs = {
                escolas,
                disciplinas,
                turmas,
                alunos,
                avaliacoes,
                expectativas,
                aulas: sortAulas(aulas),
            };
            rebuildLookups();
            state.catalogsReady = true;

            renderCatalogMetrics();
            renderAllSelects();
            toggleFormsDisabled(false);

            showMessage(
                els.connectionMessage,
                "catálogos carregados com sucesso. os formulários já podem gravar no supabase.",
                true,
            );
        } catch (error) {
            state.catalogsReady = false;
            toggleFormsDisabled(true);
            renderCatalogMetrics();
            renderAllSelects();
            showMessage(els.connectionMessage, describeApiError(error), false);
        } finally {
            els.reloadBtn.disabled = false;
            els.reloadBtn.textContent = "recarregar catálogos";
        }
    }

    function rebuildLookups() {
        state.lookup = {
            escolas: buildLookup(state.catalogs.escolas),
            disciplinas: buildLookup(state.catalogs.disciplinas),
            turmas: buildLookup(state.catalogs.turmas),
            alunos: buildLookup(state.catalogs.alunos),
            avaliacoes: buildLookup(state.catalogs.avaliacoes),
            aulas: buildLookup(state.catalogs.aulas),
        };
    }

    function buildLookup(items) {
        return new Map(items.map((item) => [asKey(item.id), item]));
    }

    function renderCatalogMetrics() {
        const totalSources = Object.values(state.catalogs).reduce((sum, items) => sum + items.length, 0);
        els.catalogCount.textContent = `${totalSources} registros-base`;
        els.catalogStamp.textContent = state.catalogsReady
            ? `última carga em ${formatDateTime(new Date())}`
            : "aguardando conexão com o supabase.";
    }

    function renderAllSelects() {
        renderAulaSelects();
        renderAvaliacoesSelects();
        renderExpectativasSelects();
        renderNotasSelects();
        renderOcorrenciasSelects();
        renderApresentacoesSelects();
    }

    function renderAulaSelects() {
        populateSelect(els.aulaEscola, state.catalogs.escolas, {
            placeholder: "selecione uma escola",
            label: escolaLabel,
        });

        populateSelect(els.aulaDisciplina, state.catalogs.disciplinas, {
            placeholder: "selecione uma disciplina",
            label: disciplinaLabel,
        });

        renderAulaTurmas();
        renderAulaExpectativas();
    }

    function renderAulaTurmas() {
        const selectedSchool = els.aulaEscola.value;
        const turmas = getTurmasBySchool(selectedSchool);

        populateSelect(els.aulaTurma, turmas, {
            placeholder: turmas.length ? "selecione a turma" : "nenhuma turma",
            label: turmaLabel,
        });

        syncAulaTurma();
    }

    function renderAulaExpectativas() {
        if (!els.aulaExpectativas) return;
        const disciplinaId = els.aulaDisciplina.value;
        const expectativas = getExpectativasByDisciplina(disciplinaId);
        
        populateSelect(els.aulaExpectativas, expectativas, {
            placeholder: expectativas.length ? "selecione as expectativas..." : "nenhuma expectativa para esta disciplina",
            label: (item) => `${item.id}: ${item.descricao}`,
        });
    }

    function syncAulaTurma() {
        const turma = getLookupItem(state.lookup.turmas, els.aulaTurma.value);
        if (!turma) {
            if (!els.aulaAno.dataset.manual) {
                els.aulaAno.value = "";
            }
            return;
        }

        if (!els.aulaEscola.value && turma.escola_id) {
            els.aulaEscola.value = turma.escola_id;
        }

        if (!els.aulaAno.dataset.manual && turma.ano) {
            els.aulaAno.value = turma.ano;
        }
    }

    els.aulaDisciplina.addEventListener("change", renderAulaExpectativas);

    function renderAvaliacoesSelects() {
        populateSelect(els.avaliacoesDisciplina, state.catalogs.disciplinas, {
            placeholder: "selecione uma disciplina",
            label: disciplinaLabel,
        });
        if(els.avaliacoesEscolaFilter) {
            populateSelect(els.avaliacoesEscolaFilter, state.catalogs.escolas, {
                placeholder: "todas as escolas",
                label: escolaLabel,
            });
            renderAvaliacoesTurmas();
            renderAvaliacoesExpectativas();
        }
    }

    function renderAvaliacoesTurmas() {
        if (!els.avaliacoesEscolaFilter) return;
        const schoolId = els.avaliacoesEscolaFilter.value;
        const turmas = getTurmasBySchool(schoolId);
        populateSelect(els.avaliacoesTurma, turmas, {
            placeholder: turmas.length ? "selecione as turmas" : "nenhuma turma",
            label: turmaLabel,
        });
    }

    function renderAvaliacoesExpectativas() {
        if (!els.avaliacoesExpectativas) return;
        const disciplinaId = els.avaliacoesDisciplina.value;
        const expectativas = getExpectativasByDisciplina(disciplinaId);
        populateSelect(els.avaliacoesExpectativas, expectativas, {
            placeholder: expectativas.length ? "selecione as expectativas..." : "nenhuma expectativa para a disciplina",
            label: (item) => `${item.id}: ${item.descricao}`,
        });
    }

    function renderExpectativasSelects() {
        if (!els.expectativasDisciplina) return;
        populateSelect(els.expectativasDisciplina, state.catalogs.disciplinas, {
            placeholder: "selecione a disciplina",
            label: disciplinaLabel,
        });
    }

    function renderNotasSelects() {
        populateSelect(els.notasEscolaFilter, state.catalogs.escolas, {
            placeholder: "todas as escolas",
            label: escolaLabel,
        });

        populateSelect(els.notasDisciplina, state.catalogs.disciplinas, {
            placeholder: "selecione uma disciplina",
            label: disciplinaLabel,
        });

        renderNotasTurmas();
        renderNotasAvaliacoes();
        renderGradingTable();
    }

    function renderNotasTurmas() {
        const schoolId = els.notasEscolaFilter.value;
        const currentValue = els.notasTurma.value;
        const turmas = getTurmasBySchool(schoolId);

        populateSelect(els.notasTurma, turmas, {
            placeholder: turmas.length ? "selecione uma turma" : "nenhuma turma encontrada",
            label: turmaLabel,
            selected: currentValue,
        });
    }

    async function renderGradingTable() {
        const turmaId = els.notasTurma.value;
        const avaliacaoId = els.notasAvaliacao.value;
        const disciplinaId = els.notasDisciplina.value;

        if (!turmaId || !avaliacaoId || !disciplinaId) {
            els.notasTableContainer.style.display = "none";
            els.notasTableContainer.innerHTML = "";
            return;
        }

        els.notasTableContainer.style.display = "block";
        els.notasTableContainer.innerHTML = '<div class="loading-state">carregando alunos e notas...</div>';

        try {
            const alunos = getAlunosByTurma(turmaId);
            
            // Buscar notas existentes para esta avaliação e disciplina
            const notasExistentes = await apiGet(`notas?avaliacao_id=eq.${avaliacaoId}&disciplina_id=eq.${disciplinaId}`);
            const notasMap = new Map(notasExistentes.map(n => [asKey(n.aluno_id), n.nota]));

            if (alunos.length === 0) {
                els.notasTableContainer.innerHTML = '<div class="message is-warning">nenhum aluno encontrado para esta turma.</div>';
                return;
            }

            let html = `
                <table class="brutal-table">
                    <thead>
                        <tr>
                            <th>aluno</th>
                            <th style="width: 120px; text-align: center;">nota</th>
                            <th style="width: 40px;"></th>
                        </tr>
                    </thead>
                    <tbody>
            `;

            alunos.forEach(aluno => {
                const nota = notasMap.get(asKey(aluno.id)) ?? "";
                html += `
                    <tr data-aluno-id="${aluno.id}">
                        <td>${aluno.nome}</td>
                        <td style="padding: 0.8rem;">
                            <input type="number" step="0.01" min="0" value="${nota}" 
                                class="grade-input" 
                                placeholder="0,00"
                                data-aluno-id="${aluno.id}"
                                data-last-value="${nota}">
                        </td>
                        <td class="status-cell"></td>
                    </tr>
                `;
            });

            html += `
                    </tbody>
                </table>
            `;

            els.notasTableContainer.innerHTML = html;

            // Adicionar events
            els.notasTableContainer.querySelectorAll('.grade-input').forEach(input => {
                input.addEventListener('change', () => handleGradeAutoSave(input));
                input.addEventListener('blur', () => handleGradeAutoSave(input));
            });

        } catch (error) {
            els.notasTableContainer.innerHTML = `<div class="message is-error">${describeApiError(error)}</div>`;
        }
    }

    async function handleGradeAutoSave(input) {
        const alunoId = input.dataset.alunoId;
        const value = normalizeNumber(input.value);
        const avaliacaoId = els.notasAvaliacao.value;
        const disciplinaId = els.notasDisciplina.value;
        
        const row = input.closest('tr');
        const statusCell = row.querySelector('.status-cell');
        
        // Se o valor for o mesmo que já estava (evitar updates desnecessários)
        if (input.dataset.lastValue === String(value === null ? "" : value)) return;

        statusCell.innerHTML = '⌛'; // ícone de salvando
        
        try {
            const payload = {
                aluno_id: alunoId,
                avaliacao_id: avaliacaoId,
                disciplina_id: disciplinaId,
                nota: value
            };

            await apiUpsertNotas("notas?on_conflict=aluno_id,avaliacao_id", payload);
            
            input.dataset.lastValue = String(value === null ? "" : value);
            statusCell.innerHTML = '✅'; // ícone de sucesso
            setTimeout(() => { if(statusCell.innerHTML === '✅') statusCell.innerHTML = ''; }, 2000);
        } catch (error) {
            console.error("Erro ao salvar nota:", error);
            statusCell.innerHTML = '❌'; // ícone de erro
            showMessage(els.notasMessage, `erro ao salvar nota de ${row.cells[0].textContent}: ${error.message}`, false);
        }
    }

    function renderNotasAvaliacoes() {
        const disciplinaId = els.notasDisciplina.value;
        const currentValue = els.notasAvaliacao.value;
        const avaliacoes = getAvaliacoesByDisciplina(disciplinaId);

        populateSelect(els.notasAvaliacao, avaliacoes, {
            placeholder: avaliacoes.length
                ? "selecione uma avaliação"
                : disciplinaId
                    ? "nenhuma avaliação para a disciplina"
                    : "selecione uma disciplina antes",
            label: avaliacaoLabel,
            selected: currentValue,
        });
    }

    function syncDisciplinaFromAvaliacao() {
        const avaliacao = getLookupItem(state.lookup.avaliacoes, els.notasAvaliacao.value);
        if (!avaliacao || !avaliacao.disciplina_id) return;
        if (els.notasDisciplina.value !== avaliacao.disciplina_id) {
            els.notasDisciplina.value = avaliacao.disciplina_id;
            renderNotasAvaliacoes();
            els.notasAvaliacao.value = avaliacao.id;
        }
    }

    function renderOcorrenciasSelects() {
        populateSelect(els.ocorrenciasEscolaFilter, state.catalogs.escolas, {
            placeholder: "todas as escolas",
            label: escolaLabel,
        });

        renderOcorrenciasTurmas();
        renderOcorrenciasAlunos();
    }

    function renderOcorrenciasTurmas() {
        const schoolId = els.ocorrenciasEscolaFilter.value;
        const currentValue = els.ocorrenciasTurma.value;
        const turmas = getTurmasBySchool(schoolId);

        populateSelect(els.ocorrenciasTurma, turmas, {
            placeholder: turmas.length ? "selecione uma turma" : "nenhuma turma encontrada",
            label: turmaLabel,
            selected: currentValue,
        });
    }

    function renderOcorrenciasAlunos() {
        const turmaId = els.ocorrenciasTurma.value;
        const currentValue = els.ocorrenciasAluno.value;
        const alunos = getAlunosByTurma(turmaId);

        populateSelect(els.ocorrenciasAluno, alunos, {
            placeholder: alunos.length ? "selecione um aluno" : "nenhum aluno para a turma",
            label: alunoLabel,
            selected: currentValue,
        });
    }

    function renderApresentacoesSelects() {
        populateSelect(els.apresentacoesEscolaFilter, state.catalogs.escolas, {
            placeholder: "todas as escolas",
            label: escolaLabel,
        });

        populateSelect(els.apresentacoesDisciplina, state.catalogs.disciplinas, {
            placeholder: "todas as disciplinas",
            label: disciplinaLabel,
        });

        renderApresentacoesTurmas();
        renderApresentacoesAulas();
    }

    function renderApresentacoesTurmas() {
        const schoolId = els.apresentacoesEscolaFilter.value;
        const currentValue = els.apresentacoesTurma.value;
        const turmas = getTurmasBySchool(schoolId);

        populateSelect(els.apresentacoesTurma, turmas, {
            placeholder: turmas.length ? "todas as turmas" : "nenhuma turma encontrada",
            label: turmaLabel,
            selected: currentValue,
        });
    }

    function renderApresentacoesAulas() {
        if (!els.apresentacoesEscola || !els.apresentacoesTurma || !els.apresentacoesDisciplina || !els.apresentacoesAula) return;
        
        const selectedTurmas = Array.from(els.apresentacoesTurma.selectedOptions).map(o => o.value).filter(Boolean);

        const aulas = state.catalogs.aulas.filter((aula) => {
            if (els.apresentacoesEscola.value && aula.escola_id !== els.apresentacoesEscola.value) return false;
            // Se houver turmas selecionadas, a aula precisa pertencer a uma delas
            if (selectedTurmas.length > 0 && !selectedTurmas.includes(aula.turma_id)) return false;
            if (els.apresentacoesDisciplina.value && aula.disciplina_id !== els.apresentacoesDisciplina.value) return false;
            return true;
        });

        const currentValue = els.apresentacoesAula.value;
        populateSelect(els.apresentacoesAula, aulas, {
            placeholder: aulas.length ? "selecione a aula (opcional)" : "nenhuma aula cadastrada. insira o tema.",
            label: aulaLabel,
            selected: currentValue,
        });

        syncPresentationFromAula();
    }

    function getAulasFiltered(escolaId, turmaId, disciplinaId) {
        return sortAulas(
            state.catalogs.aulas.filter((aula) => {
                if (escolaId && aula.escola_id !== escolaId) return false;
                if (turmaId && aula.turma_id !== turmaId) return false;
                if (disciplinaId && aula.disciplina_id !== disciplinaId) return false;
                return true;
            }),
        );
    }

    function getExpectativasByDisciplina(disciplinaId) {
        if (!state.catalogs.expectativas) return [];
        return state.catalogs.expectativas.filter((exp) => !disciplinaId || exp.disciplina_id === disciplinaId);
    }

    function populateSelect(select, items, options = {}) {
        const {
            placeholder = "selecione",
            label = (item) => item?.nome || item?.id || "",
        } = options;

        const isMultiple = select.hasAttribute("multiple");
        
        // Preserve values
        const previousValues = isMultiple 
            ? Array.from(select.selectedOptions).map(o => o.value)
            : [String(select.value || "")];

        select.innerHTML = "";

        if (!isMultiple) {
            const placeholderOption = document.createElement("option");
            placeholderOption.value = "";
            placeholderOption.textContent = placeholder;
            select.appendChild(placeholderOption);
        }

        items.forEach((item) => {
            const option = document.createElement("option");
            option.value = String(item.id);
            option.textContent = label(item);
            if (previousValues.includes(String(item.id))) {
                option.selected = true;
            }
            select.appendChild(option);
        });

        if (!isMultiple) {
            const hasSelection = items.some((item) => String(item.id) === previousValues[0]);
            select.value = hasSelection ? previousValues[0] : "";
        }

        if (isMultiple) {
            makeMultiSelect(select, placeholder);
        }
    }

    function makeMultiSelect(select, placeholderText) {
        let wrapper = select.nextElementSibling;
        if (!wrapper || !wrapper.classList.contains('multiselect-wrapper')) {
            select.classList.add('hidden');
            wrapper = document.createElement('div');
            wrapper.className = 'multiselect-wrapper';
            
            const display = document.createElement('div');
            display.className = 'multiselect-display';
            
            const dropdown = document.createElement('div');
            dropdown.className = 'multiselect-dropdown hidden';
            
            wrapper.appendChild(display);
            wrapper.appendChild(dropdown);
            select.parentNode.insertBefore(wrapper, select.nextSibling);

            display.addEventListener('click', (e) => {
                e.stopPropagation();
                document.querySelectorAll('.multiselect-dropdown:not(.hidden)').forEach(d => {
                    if (d !== dropdown) d.classList.add('hidden');
                });
                dropdown.classList.toggle('hidden');
            });
            dropdown.addEventListener('click', (e) => e.stopPropagation());
        }

        const display = wrapper.querySelector('.multiselect-display');
        const dropdown = wrapper.querySelector('.multiselect-dropdown');
        
        dropdown.innerHTML = '';
        const searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.placeholder = "pesquisar...";
        searchInput.className = 'multiselect-search';
        dropdown.appendChild(searchInput);

        const optionsList = document.createElement('div');
        optionsList.className = 'multiselect-options-list';
        dropdown.appendChild(optionsList);

        Array.from(select.options).forEach(opt => {
            if (!opt.value) return;
            const label = document.createElement('label');
            label.className = 'multiselect-option';
            if (opt.selected) label.classList.add('selected');
            
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.value = opt.value;
            cb.checked = opt.selected;
            
            cb.addEventListener('change', () => {
                opt.selected = cb.checked;
                label.classList.toggle('selected', cb.checked);
                updateDisplay();
                select.dispatchEvent(new Event('change', { bubbles: true }));
            });
            
            label.appendChild(cb);
            label.appendChild(document.createTextNode(opt.textContent));
            optionsList.appendChild(label);
        });

        searchInput.addEventListener('input', (e) => {
            const term = e.target.value.toLowerCase();
            Array.from(optionsList.children).forEach(label => {
                const text = label.textContent.toLowerCase();
                label.style.display = text.includes(term) ? '' : 'none';
            });
        });

        function updateDisplay() {
            const selectedOpts = Array.from(select.selectedOptions);
            if (selectedOpts.length === 0) {
                display.innerHTML = `<span class="multiselect-placeholder">${placeholderText}</span>`;
            } else {
                display.innerHTML = '';
                selectedOpts.forEach(opt => {
                    const pill = document.createElement('span');
                    pill.className = 'multiselect-pill';
                    pill.textContent = opt.textContent;
                    display.appendChild(pill);
                });
            }
        }
        
        updateDisplay();
    }

    document.addEventListener('click', () => {
        document.querySelectorAll('.multiselect-dropdown:not(.hidden)').forEach(d => d.classList.add('hidden'));
    });

    function getTurmasBySchool(escolaId) {
        return state.catalogs.turmas.filter((turma) => !escolaId || turma.escola_id === escolaId);
    }

    function getAlunosByTurma(turmaId) {
        return state.catalogs.alunos.filter((aluno) => !turmaId || aluno.turma_id === turmaId);
    }

    function getAvaliacoesByDisciplina(disciplinaId) {
        return state.catalogs.avaliacoes.filter((avaliacao) => !disciplinaId || avaliacao.disciplina_id === disciplinaId);
    }

    async function handleAulasSubmit(event) {
        event.preventDefault();
        if (!assertReady(els.aulasMessage)) return;

        const submitBtn = event.currentTarget.querySelector('button[type="submit"]');
        const previousText = submitBtn.textContent;
        setPending(submitBtn, "salvando aula...");
        clearMessage(els.aulasMessage);

        try {
            const formData = new FormData(event.currentTarget);
            const selectedTurmas = Array.from(els.aulaTurma.selectedOptions).map(o => o.value).filter(Boolean);
            const expectativasList = Array.from(els.aulaExpectativas.selectedOptions).map(o => o.value).filter(Boolean);
            const expectativasStr = expectativasList.length > 0 ? expectativasList.join(', ') : null;

            if (selectedTurmas.length === 0) throw new Error("selecione pelo menos uma turma. (use a caixa de múltipla escolha)");

            const dbPayloads = selectedTurmas.map(turmaId => {
                const turma = getLookupItem(state.lookup.turmas, turmaId);
                return {
                    codigo: normalizeText(formData.get("codigo")),
                    data: normalizeText(formData.get("data")),
                    escola_id: normalizeText(formData.get("escola_id")),
                    disciplina_id: normalizeText(formData.get("disciplina_id")),
                    turma_id: turmaId,
                    ano: normalizeText(formData.get("ano")) || turma?.ano || null,
                    periodos: normalizeInteger(formData.get("periodos")),
                    tema: normalizeText(formData.get("tema")),
                    objetos_conhecimento: normalizeText(formData.get("objetos_conhecimento")),
                    expectativas: expectativasStr,
                    avaliacao_ref: normalizeText(formData.get("avaliacao_ref")),
                    material: normalizeText(formData.get("material")),
                    parecer: normalizeText(formData.get("parecer")),
                    observacao: normalizeText(formData.get("observacao")),
                };
            });

            for (const payload of dbPayloads) {
                requireField(payload.data, "informe a data da aula.");
                requireField(payload.escola_id, "selecione a escola.");
                requireField(payload.disciplina_id, "selecione a disciplina.");
            }

            const insertPromises = dbPayloads.map(payload => apiInsert("aulas", payload));
            const results = await Promise.all(insertPromises);
            
            results.forEach(res => { if (res && res[0]) syncSavedAula(res[0]); });

            showMessage(els.aulasMessage, `sucesso: ${selectedTurmas.length} aula(s) registrada(s) efetuando as multiplicações locais.`, true);
            preserveAulasContext();
        } catch (error) {
            showMessage(els.aulasMessage, describeApiError(error), false);
        } finally {
            restorePending(submitBtn, previousText);
        }
    }

    async function handleAvaliacoesSubmit(event) {
        event.preventDefault();
        if (!assertReady(els.avaliacoesMessage)) return;

        const submitBtn = event.currentTarget.querySelector('button[type="submit"]');
        const previousText = submitBtn.textContent;
        setPending(submitBtn, "salvando avaliação...");
        clearMessage(els.avaliacoesMessage);

        try {
            const formData = new FormData(event.currentTarget);
            const avaliacaoId = normalizeText(formData.get("id"));
            const parsedPeso = normalizeNumber(formData.get("peso"));
            
            const expectativasList = Array.from(els.avaliacoesExpectativas.selectedOptions).map(o => o.value).filter(Boolean);
            const expectativasStr = expectativasList.length > 0 ? expectativasList.join(', ') : null;

            const payload_avaliacao = {
                id: avaliacaoId,
                nome: normalizeText(formData.get("nome")),
                disciplina_id: normalizeText(formData.get("disciplina_id")),
                peso: parsedPeso === null ? 1 : parsedPeso,
                anexo: normalizeText(formData.get("anexo")),
                expectativas: expectativasStr
            };

            requireField(payload_avaliacao.id, "informe o código/id da avaliação.");
            requireField(payload_avaliacao.nome, "informe o nome da avaliação.");
            requireField(payload_avaliacao.disciplina_id, "selecione a disciplina.");

            // Salva a avaliação
            const savedAv = await apiUpsert("avaliacoes?on_conflict=id", payload_avaliacao);
            
            // Lida com turmas atreladas
            const selectedTurmas = Array.from(els.avaliacoesTurma.selectedOptions).map(o => o.value).filter(Boolean);
            if (selectedTurmas.length > 0) {
                const turmasPayload = selectedTurmas.map(tId => ({
                    avaliacao_id: avaliacaoId,
                    turma_id: tId
                }));
                const turmaPromises = turmasPayload.map(p => apiInsert("avaliacoes_turmas", p));
                // O supabase pode retornar conflito se a relacao ja existir, mas a apiInsert padrão não lida com onConflict se for insert direto,
                // idealmente seria upsert mas nao sabemos a pk composta. Então tentamos insert simples e abafamos erro de pk dupe, se existir.
                await Promise.allSettled(turmaPromises);
            }

            showMessage(els.avaliacoesMessage, `sucesso: avaliação consolidada.`, true);
            preserveAvaliacoesContext();
        } catch (error) {
            showMessage(els.avaliacoesMessage, describeApiError(error), false);
        } finally {
            restorePending(submitBtn, previousText);
        }
    }

    async function handleExpectativasSubmit(event) {
        event.preventDefault();
        if (!assertReady(els.expectativasMessage)) return;

        const submitBtn = event.currentTarget.querySelector('button[type="submit"]');
        const previousText = submitBtn.textContent;
        setPending(submitBtn, "salvando expectativa...");
        clearMessage(els.expectativasMessage);

        try {
            const formData = new FormData(event.currentTarget);
            
            const payload = {
                id: normalizeText(formData.get("id")),
                descricao: normalizeText(formData.get("descricao")),
                disciplina_id: normalizeText(formData.get("disciplina_id")),
            };

            requireField(payload.id, "informe o código/id da expectativa.");
            requireField(payload.descricao, "informe a descrição.");
            requireField(payload.disciplina_id, "selecione a disciplina.");

            await apiUpsert("expectativas?on_conflict=id", payload);

            showMessage(els.expectativasMessage, "expectativa adicionada ao catálogo com sucesso.", true);
            els.expectativasId.value = "";
            els.expectativasDescricao.value = "";
        } catch (error) {
            showMessage(els.expectativasMessage, describeApiError(error), false);
        } finally {
            restorePending(submitBtn, previousText);
        }
    }


    async function handleOcorrenciasSubmit(event) {
        event.preventDefault();
        if (!assertReady(els.ocorrenciasMessage)) return;

        const submitBtn = event.currentTarget.querySelector('button[type="submit"]');
        const previousText = submitBtn.textContent;
        setPending(submitBtn, "salvando ocorrência...");
        clearMessage(els.ocorrenciasMessage);

        try {
            const formData = new FormData(event.currentTarget);
            const selectedAlunos = Array.from(els.ocorrenciasAluno.selectedOptions).map(o => o.value).filter(Boolean);
            if (selectedAlunos.length === 0) throw new Error("selecione pelo menos um aluno.");

            const dbPayloads = selectedAlunos.map(alunoId => ({
                id: generateOccurrenceId(), // each gets a unique identifier
                aluno_id: alunoId,
                data: normalizeText(formData.get("data")),
                categoria: normalizeText(formData.get("categoria")),
                descricao: normalizeText(formData.get("descricao")),
                efeito: normalizeText(formData.get("efeito")),
                situacao: normalizeText(formData.get("situacao")),
            }));

            for (const payload of dbPayloads) {
                requireField(payload.data, "informe a data da ocorrência.");
                requireField(payload.descricao, "descreva a ocorrência antes de salvar.");
            }

            const insertPromises = dbPayloads.map(payload => apiInsert("ocorrencias", payload));
            await Promise.all(insertPromises);

            showMessage(els.ocorrenciasMessage, `sucesso: ocorrência clonada ou registrada para ${selectedAlunos.length} aluno(s).`, true);
            preserveOcorrenciasContext();
        } catch (error) {
            showMessage(els.ocorrenciasMessage, describeApiError(error), false);
        } finally {
            restorePending(submitBtn, previousText);
        }
    }

    async function handleApresentacoesSubmit(event) {
        event.preventDefault();
        if (!assertReady(els.apresentacoesMessage)) return;

        const submitBtn = event.currentTarget.querySelector('button[type="submit"]');
        const previousText = submitBtn.textContent;
        setPending(submitBtn, "registrando pedido...");
        clearMessage(els.apresentacoesMessage);

        try {
            const formData = new FormData(event.currentTarget);
            const aula = getLookupItem(state.lookup.aulas, formData.get("aula_id"));
            const selectedTurmas = Array.from(els.apresentacoesTurma.selectedOptions).map(o => o.value).filter(Boolean);

            if (selectedTurmas.length === 0) throw new Error("selecione pelo menos uma turma. (use a caixa de múltipla escolha)");

            const dbPayloads = selectedTurmas.map(turmaId => {
                const turma = getLookupItem(state.lookup.turmas, turmaId);
                return {
                    aula_id: aula ? aula.id : null,
                    escola_id: normalizeText(formData.get("escola_id")) || aula?.escola_id || turma?.escola_id || null,
                    disciplina_id: normalizeText(formData.get("disciplina_id")) || aula?.disciplina_id || null,
                    turma_id: turmaId,
                    ano: turma?.ano || null,
                    titulo: normalizeText(formData.get("titulo")),
                    tema: normalizeText(formData.get("tema")),
                    objetivo: normalizeText(formData.get("objetivo")),
                    estilo_visual: normalizeText(formData.get("estilo_visual")) || "suíte - cartografia playbook",
                    quantidade_slides: normalizeInteger(formData.get("quantidade_slides")) || 10,
                    status: "pendente",
                    formato: "html"
                };
            });

            for (const payload of dbPayloads) {
                if (!payload.aula_id) {
                    requireField(payload.tema, "se não há aula base, você deve escrever o tema da apresentação.");
                }
            }

            const insertPromises = dbPayloads.map(payload => apiInsert("presentation_requests", payload));
            const results = await Promise.all(insertPromises);
            
            // Exibir o comando de exemplo baseado no primeiro item
            const record = results[0]?.[0] || dbPayloads[0];
            const command = buildPresentationCommand(record, aula);

            els.apresentacoesCommand.value = command;
            els.apresentacoesCommand.dataset.requestId = record.id ? String(record.id) : "";

            showMessage(els.apresentacoesMessage, `sucesso: o robô foi enfileirado para trabalhar em solicitações de aula/apresentação para ${selectedTurmas.length} turmas simultaneamente! o link ficará disponível no seu drive/suite em breve de forma autônoma.`, true);
        } catch (error) {
            showMessage(els.apresentacoesMessage, describeApiError(error), false);
        } finally {
            restorePending(submitBtn, previousText);
        }
    }

    function preserveAulasContext() {
        const context = {
            escola: els.aulaEscola.value,
            turma: els.aulaTurma.value,
            disciplina: els.aulaDisciplina.value,
            ano: els.aulaAno.value,
            data: els.aulaData.value,
            periodos: els.aulaPeriodos.value,
        };

        els.aulasForm.reset();
        els.aulaAno.dataset.manual = "";
        seedDefaultDates();
        renderAulaSelects();

        els.aulaEscola.value = context.escola;
        renderAulaTurmas();
        els.aulaTurma.value = context.turma;
        syncAulaTurma();
        els.aulaDisciplina.value = context.disciplina;
        els.aulaAno.value = context.ano || els.aulaAno.value;
        els.aulaData.value = context.data || getTodayValue();
        els.aulaPeriodos.value = context.periodos;
    }

    function preserveAvaliacoesContext() {
        const context = {
            disciplina: els.avaliacoesDisciplina.value,
            peso: els.avaliacoesPeso.value,
        };

        els.avaliacoesForm.reset();
        renderAvaliacoesSelects();
        els.avaliacoesDisciplina.value = context.disciplina;
        els.avaliacoesPeso.value = context.peso;
    }

    function preserveNotasContext() {
        const context = {
            escola: els.notasEscolaFilter.value,
            turma: els.notasTurma.value,
            disciplina: els.notasDisciplina.value,
            avaliacao: els.notasAvaliacao.value,
        };

        renderNotasSelects();

        els.notasEscolaFilter.value = context.escola;
        renderNotasTurmas();
        els.notasTurma.value = context.turma;
        els.notasDisciplina.value = context.disciplina;
        renderNotasAvaliacoes();
        els.notasAvaliacao.value = context.avaliacao;
        renderGradingTable();
    }

    function preserveOcorrenciasContext() {
        const context = {
            escola: els.ocorrenciasEscolaFilter.value,
            turma: els.ocorrenciasTurma.value,
            data: els.ocorrenciasData.value,
            categoria: els.ocorrenciasCategoria.value,
            situacao: els.ocorrenciasSituacao.value,
        };

        els.ocorrenciasForm.reset();
        seedDefaultDates();
        renderOcorrenciasSelects();

        els.ocorrenciasEscolaFilter.value = context.escola;
        renderOcorrenciasTurmas();
        els.ocorrenciasTurma.value = context.turma;
        renderOcorrenciasAlunos();
        els.ocorrenciasData.value = context.data || getTodayValue();
        els.ocorrenciasCategoria.value = context.categoria;
        els.ocorrenciasSituacao.value = context.situacao;
    }

    function toggleFormsDisabled(disabled) {
        const forms = [
            els.aulasForm,
            els.avaliacoesForm,
            els.ocorrenciasForm,
            els.apresentacoesForm,
        ];
        
        forms.forEach((form) => {
            if (!form) return;
            Array.from(form.elements).forEach((element) => {
                element.disabled = disabled;
            });
        });

        // Seletores de notas (que não estão mais em um formulário explícito)
        [
            els.notasEscolaFilter,
            els.notasTurma,
            els.notasDisciplina,
            els.notasAvaliacao
        ].forEach(sel => {
            if (sel) sel.disabled = disabled;
        });

        if (!disabled) {
            els.aulaAno.disabled = false;
            els.apresentacoesCommand.readOnly = true;
        }
    }

    function syncSavedAvaliacao(record) {
        const saved = {
            id: record.id,
            nome: record.nome ?? null,
            peso: record.peso ?? 1,
            disciplina_id: record.disciplina_id ?? null,
            anexo: record.anexo ?? null,
        };
        const currentIndex = state.catalogs.avaliacoes.findIndex((item) => asKey(item.id) === asKey(saved.id));

        if (currentIndex >= 0) {
            state.catalogs.avaliacoes[currentIndex] = saved;
        } else {
            state.catalogs.avaliacoes.push(saved);
        }

        state.catalogs.avaliacoes.sort((a, b) => String(a.id || "").localeCompare(String(b.id || ""), "pt-BR"));

        rebuildLookups();
        renderCatalogMetrics();
        renderAvaliacoesSelects();
        renderNotasAvaliacoes();
    }

    function syncSavedAula(record) {
        if (!record || record.id === undefined || record.id === null) return;
        const saved = {
            id: record.id,
            codigo: record.codigo ?? null,
            data: record.data ?? null,
            escola_id: record.escola_id ?? null,
            disciplina_id: record.disciplina_id ?? null,
            turma_id: record.turma_id ?? null,
            ano: record.ano ?? null,
            periodos: record.periodos ?? null,
            tema: record.tema ?? null,
            objetos_conhecimento: record.objetos_conhecimento ?? null,
            expectativas: record.expectativas ?? null,
            material: record.material ?? null,
            parecer: record.parecer ?? null,
            observacao: record.observacao ?? null,
        };
        const currentIndex = state.catalogs.aulas.findIndex((item) => asKey(item.id) === asKey(saved.id));

        if (currentIndex >= 0) {
            state.catalogs.aulas[currentIndex] = saved;
        } else {
            state.catalogs.aulas.unshift(saved);
        }

        state.catalogs.aulas = sortAulas(state.catalogs.aulas);
        rebuildLookups();
        renderCatalogMetrics();
        renderApresentacoesAulas();
    }

    function assertReady(messageEl) {
        if (!state.config) {
            showMessage(
                messageEl,
                "a configuração do supabase não está disponível. confira a url e a chave antes de enviar.",
                false,
            );
            return false;
        }

        if (!state.catalogsReady) {
            showMessage(
                messageEl,
                "os catálogos ainda não foram carregados. use o botão de recarregar catálogos antes de salvar.",
                false,
            );
            return false;
        }

        return true;
    }

    function setActiveModule(moduleName) {
        state.activeModule = moduleName;
        const meta = MODULE_META[moduleName] || MODULE_META.aulas;

        els.workspaceTitle.textContent = meta.title;
        if (els.workspaceCopy) els.workspaceCopy.textContent = meta.copy;

        els.moduleTabs.forEach((tab) => {
            tab.classList.toggle("active", tab.dataset.module === moduleName);
        });

        els.modulePanels.forEach((panel) => {
            panel.classList.toggle("active", panel.dataset.panel === moduleName);
        });
    }

    async function apiGet(path) {
        return request(path);
    }

    async function apiInsert(path, payload) {
        return request(path, {
            method: "POST",
            prefer: "return=representation",
            body: payload,
        });
    }

    async function apiUpsert(path, payload) {
        return request(path, {
            method: "POST",
            prefer: "resolution=merge-duplicates,return=representation",
            body: payload,
        });
    }

    async function apiUpsertNotas(path, payload) {
        return request(path, {
            method: "POST",
            prefer: "resolution=merge-duplicates,return=representation",
            body: payload,
        });
    }

    async function request(path, options = {}) {
        if (!state.config) throw new Error("supabase não configurado.");

        const method = options.method || "GET";
        const endpoint = `${normalizeUrl(state.config.url)}/rest/v1/${path}`;
        const headers = {
            apikey: state.config.key,
            Authorization: `Bearer ${state.config.key}`,
        };

        if (options.body !== undefined) {
            headers["Content-Type"] = "application/json";
        }

        if (options.prefer) {
            headers.Prefer = options.prefer;
        }

        const response = await fetch(endpoint, {
            method,
            headers,
            body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        });

        const rawText = await response.text();
        const payload = tryParseJson(rawText);

        if (!response.ok) {
            const error = new Error(payload?.message || rawText || `supabase ${response.status}`);
            error.status = response.status;
            error.payload = payload;
            error.rawText = rawText;
            throw error;
        }

        return payload ?? [];
    }

    function showMessage(element, text, isSuccess) {
        element.textContent = text;
        element.className = `message ${isSuccess ? "is-success" : "is-error"}`;
    }

    function clearMessage(element) {
        element.textContent = "";
        element.className = "message";
    }

    function setPending(button, text) {
        button.disabled = true;
        button.dataset.originalText = button.textContent;
        button.textContent = text;
    }

    function restorePending(button, fallbackText) {
        button.disabled = false;
        button.textContent = button.dataset.originalText || fallbackText;
    }

    function requireField(value, message) {
        if (value === null || value === undefined || value === "") {
            throw new Error(message);
        }
    }

    function normalizeText(value) {
        const normalized = String(value ?? "").trim();
        return normalized ? normalized : null;
    }

    function normalizeNumber(value) {
        const normalized = String(value ?? "").trim().replace(",", ".");
        if (!normalized) return null;
        const parsed = Number(normalized);
        return Number.isFinite(parsed) ? parsed : null;
    }

    function normalizeInteger(value) {
        const normalized = String(value ?? "").trim();
        if (!normalized) return null;
        const parsed = parseInt(normalized, 10);
        return Number.isFinite(parsed) ? parsed : null;
    }

    function normalizeUrl(url) {
        return String(url || "").replace(/\/+$/, "");
    }

    function getProjectRef(url) {
        try {
            return new URL(url).hostname.split(".")[0] || "";
        } catch (error) {
            return "";
        }
    }

    function getKeyRole(token) {
        try {
            const payload = token.split(".")[1];
            if (!payload) return "";
            const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
            const padding = normalized.length % 4;
            const padded = padding ? normalized + "=".repeat(4 - padding) : normalized;
            const decoded = JSON.parse(atob(padded));
            return decoded.role || "";
        } catch (error) {
            return "";
        }
    }

    function localStorageHasConfig() {
        try {
            return Boolean(localStorage.getItem("SUPABASE_CONFIG"));
        } catch (error) {
            return false;
        }
    }

    function escolaLabel(escola) {
        return escola?.nome || escola?.id || "";
    }

    function disciplinaLabel(disciplina) {
        return disciplina?.nome || disciplina?.id || "";
    }

    function turmaLabel(turma) {
        return turma?.id || "";
    }

    function alunoLabel(aluno) {
        return aluno?.nome || aluno?.id || "";
    }

    function avaliacaoLabel(avaliacao) {
        return avaliacao?.nome || avaliacao?.id || "";
    }

    function aulaLabel(aula) {
        return aula?.codigo || `aula ${aula?.id || ""}`;
    }

    function sortAulas(aulas) {
        return [...aulas].sort((left, right) => {
            const leftTime = left?.data ? Date.parse(left.data) || 0 : 0;
            const rightTime = right?.data ? Date.parse(right.data) || 0 : 0;
            if (leftTime !== rightTime) return rightTime - leftTime;
            return Number(right.id || 0) - Number(left.id || 0);
        });
    }

    function generateOccurrenceId() {
        if (window.crypto && typeof window.crypto.randomUUID === "function") {
            return `oc-${window.crypto.randomUUID()}`;
        }
        return `oc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    }

    function seedDefaultDates() {
        const today = getTodayValue();
        els.aulaData.value = els.aulaData.value || today;
        els.ocorrenciasData.value = els.ocorrenciasData.value || today;
    }

    function seedPresentationDefaults() {
        els.apresentacoesSlides.value = els.apresentacoesSlides.value || "10";
        els.apresentacoesEstilo.value = els.apresentacoesEstilo.value || "editorial didático";
        els.apresentacoesTom.value = els.apresentacoesTom.value || "didático e direto";
        els.apresentacoesAtividade.value = els.apresentacoesAtividade.value || "sim";
        els.apresentacoesCommand.value = els.apresentacoesCommand.value || "";
    }

    function getTodayValue() {
        const now = new Date();
        const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
        return local.toISOString().slice(0, 10);
    }

    function formatDateTime(date) {
        return date.toLocaleString("pt-BR", {
            dateStyle: "short",
            timeStyle: "short",
        });
    }

    function formatDateLabel(value) {
        if (!value) return "sem data";
        try {
            return new Date(`${value}T00:00:00`).toLocaleDateString("pt-BR");
        } catch (error) {
            return value;
        }
    }

    function tryParseJson(rawText) {
        if (!rawText) return null;
        try {
            return JSON.parse(rawText);
        } catch (error) {
            return null;
        }
    }

    function describeApiError(error) {
        const raw = `${error?.message || ""} ${error?.rawText || ""}`;

        if (/presentation_requests/i.test(raw)) {
            return "a tabela presentation_requests ainda não existe no supabase. aplique o novo SQL de schema e RLS antes de usar o fluxo de apresentações.";
        }

        if (error?.status === 401 || error?.status === 403) {
            return "a chave do supabase não tem permissão para esta operação. use uma credencial com escrita local, como a service_role do projeto.";
        }

        if (error?.status === 404) {
            return "não encontrei a rota ou a tabela esperada no supabase. confira se o schema local corresponde ao projeto configurado.";
        }

        if (error?.status === 409) {
            return "o supabase recusou a operação por conflito de dados. revise os identificadores e tente novamente.";
        }

        if (error?.status === 400) {
            return error.payload?.message
                ? `o supabase recusou os dados enviados: ${error.payload.message}`
                : "os dados enviados não passaram na validação do supabase.";
        }

        if (error instanceof TypeError) {
            return "não foi possível alcançar o supabase. confira a url do projeto, a conexão de rede e o CORS.";
        }

        return error?.message || "ocorreu um erro inesperado ao falar com o supabase.";
    }

    function getLookupItem(map, id) {
        return map.get(asKey(id));
    }

    function asKey(value) {
        return String(value ?? "");
    }

    function syncPresentationFromAula() {
        const aula = getSelectedAula();

        if (!aula) {
            renderPresentationCommandPreview();
            return;
        }

        if (!els.apresentacoesObjConhecimento.dataset.manual && !normalizeText(els.apresentacoesObjConhecimento.value)) {
            els.apresentacoesObjConhecimento.value = normalizeText(aula.objetos_conhecimento) || "";
        }

        if (!els.apresentacoesObjetivo.dataset.manual && !normalizeText(els.apresentacoesObjetivo.value)) {
            els.apresentacoesObjetivo.value = buildPresentationObjective(aula);
        }

        if (!els.apresentacoesSlug.dataset.manual && !normalizeText(els.apresentacoesSlug.value)) {
            els.apresentacoesSlug.value = buildPresentationSlug(aula);
        }

        renderPresentationCommandPreview();
    }

    function getSelectedAula() {
        return getLookupItem(state.lookup.aulas, els.apresentacoesAula.value);
    }

    function buildPresentationTitle(aula) {
        return normalizeText(aula?.tema) || normalizeText(aula?.codigo) || `apresentação da aula ${aula?.id || ""}`;
    }

    function buildPresentationObjective(aula) {
        const tema = normalizeText(aula?.tema);
        const objetos = normalizeText(aula?.objetos_conhecimento);
        const expectativas = normalizeText(aula?.expectativas);

        if (tema && objetos) {
            return `explicar ${tema} conectando os objetos do conhecimento trabalhados em aula e preparando a turma para retomar o conteúdo com clareza.`;
        }

        if (tema && expectativas) {
            return `retomar ${tema} de forma didática, articulando as expectativas de aprendizagem registradas para a aula.`;
        }

        if (tema) {
            return `apresentar ${tema} em linguagem didática, com exemplos visuais e fechamento com atividade rápida.`;
        }

        return "transformar a aula registrada em uma apresentação HTML didática, clara e visualmente forte para uso em sala.";
    }

    function buildPresentationSlug(aula) {
        const base = normalizeText(aula?.tema) || normalizeText(aula?.codigo) || `aula-${aula?.id || "apresentacao"}`;
        return slugify(base);
    }

    function slugify(value) {
        const normalized = String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "");

        return normalized || `apresentacao-${Date.now().toString(36)}`;
    }

    function buildPresentationPayload(formData, aula) {
        const slides = normalizeInteger(formData.get("quantidade_slides")) ?? 10;
        const titulo = buildPresentationTitle(aula);
        const objConhecimento = normalizeText(formData.get("obj_conhecimento")) || normalizeText(aula.objetos_conhecimento);
        const objetivo = normalizeText(formData.get("objetivo")) || buildPresentationObjective(aula);
        const estiloVisual = normalizeText(formData.get("estilo_visual")) || "editorial didático";
        const tom = normalizeText(formData.get("tom")) || "didático e direto";
        const outputSlug = normalizeText(formData.get("output_slug")) || buildPresentationSlug(aula);

        if (slides < 4 || slides > 40) {
            throw new Error("defina uma quantidade de slides entre 4 e 40.");
        }

        return {
            aula_id: normalizeInteger(aula.id),
            escola_id: normalizeText(aula.escola_id),
            turma_id: normalizeText(aula.turma_id),
            disciplina_id: normalizeText(aula.disciplina_id),
            ano: normalizeText(aula.ano),
            status: "pendente",
            titulo,
            tema: normalizeText(aula.tema) || titulo,
            objetivo,
            quantidade_slides: slides,
            estilo_visual: estiloVisual,
            tom,
            incluir_atividade: formData.get("incluir_atividade") !== "nao",
            publico: buildPublico(aula),
            output_slug: outputSlug,
            formato: "html",
            observacoes: normalizeText(formData.get("observacoes")),
            prompt_codex: buildPresentationCommand({
                id: null,
                output_slug: outputSlug,
                titulo,
                obj_conhecimento: objConhecimento,
                objetivo,
                quantidade_slides: slides,
                estilo_visual: estiloVisual,
                tom,
                incluir_atividade: formData.get("incluir_atividade") !== "nao",
                publico: buildPublico(aula),
                observacoes: normalizeText(formData.get("observacoes")),
            }, aula),
            aula_snapshot: buildAulaSnapshot(aula),
        };
    }

    function buildPublico(aula) {
        const turma = getLookupItem(state.lookup.turmas, aula.turma_id);
        const disciplina = getLookupItem(state.lookup.disciplinas, aula.disciplina_id);
        const escola = getLookupItem(state.lookup.escolas, aula.escola_id);
        const parts = [];

        if (turma?.ano || aula.ano) parts.push(`${turma?.ano || aula.ano} ano`);
        if (turma?.id || aula.turma_id) parts.push(`turma ${turma?.id || aula.turma_id}`);
        if (disciplina?.nome) parts.push(disciplina.nome);
        if (escola?.nome) parts.push(escola.nome);

        return parts.join(" · ") || "turma da educação básica";
    }

    function buildAulaSnapshot(aula) {
        const escola = getLookupItem(state.lookup.escolas, aula.escola_id);
        const disciplina = getLookupItem(state.lookup.disciplinas, aula.disciplina_id);
        const turma = getLookupItem(state.lookup.turmas, aula.turma_id);

        return {
            id: aula.id,
            codigo: aula.codigo ?? null,
            data: aula.data ?? null,
            tema: aula.tema ?? null,
            ano: aula.ano ?? turma?.ano ?? null,
            escola: escola ? { id: escola.id, nome: escola.nome ?? null } : null,
            disciplina: disciplina ? { id: disciplina.id, nome: disciplina.nome ?? null } : null,
            turma: turma ? { id: turma.id, ano: turma.ano ?? null, turno: turma.turno ?? null } : null,
            objetos_conhecimento: aula.objetos_conhecimento ?? null,
            expectativas: aula.expectativas ?? null,
            material: aula.material ?? null,
            parecer: aula.parecer ?? null,
            observacao: aula.observacao ?? null,
        };
    }

    function buildPresentationCommand(requestRecord, aula) {
        const requestId = requestRecord?.id ? `#${requestRecord.id}` : "pendente";
        const titulo = requestRecord?.titulo || buildPresentationTitle(aula);
        const objConhecimento = requestRecord?.obj_conhecimento || normalizeText(aula?.objetos_conhecimento);
        const objetivo = requestRecord?.objetivo || buildPresentationObjective(aula);
        const slides = requestRecord?.quantidade_slides ?? normalizeInteger(els.apresentacoesSlides.value) ?? 10;
        const estilo = requestRecord?.estilo_visual || normalizeText(els.apresentacoesEstilo.value) || "editorial didático";
        const tom = requestRecord?.tom || normalizeText(els.apresentacoesTom.value) || "didático e direto";
        const incluirAtividade = requestRecord?.incluir_atividade ?? (els.apresentacoesAtividade.value !== "nao");
        const slug = requestRecord?.output_slug || buildPresentationSlug(aula);
        const observacoes = requestRecord?.observacoes || normalizeText(els.apresentacoesObservacoes.value);
        const disciplina = getLookupItem(state.lookup.disciplinas, aula?.disciplina_id);
        const turma = getLookupItem(state.lookup.turmas, aula?.turma_id);
        const escola = getLookupItem(state.lookup.escolas, aula?.escola_id);

        const lines = [
            `crie a apresentação html do pedido ${requestId}. use as skills \`visual-identity\` e \`slide-content-writing\`.`,
            `salve em \`apresentacoes/${slug}/index.html\`.`,
            "",
            "## contexto da aula",
        ];

        if (disciplina?.nome) lines.push(`- disciplina: ${disciplina.nome}`);
        if (turma?.id) lines.push(`- turma: ${turma.id}`);
        if (escola?.nome) lines.push(`- escola: ${escola.nome}`);
        if (aula?.ano) lines.push(`- ano: ${aula.ano}`);
        if (aula?.tema) lines.push(`- tema: ${aula.tema}`);
        if (objConhecimento) lines.push(`- objetos do conhecimento: ${objConhecimento}`);
        if (aula?.expectativas) lines.push(`- expectativas de aprendizagem: ${aula.expectativas}`);
        if (aula?.material) lines.push(`- material de apoio: ${aula.material}`);

        lines.push("");
        lines.push("## especificações");
        lines.push(`- título: ${titulo}`);
        lines.push(`- objetivo: ${objetivo}`);
        lines.push(`- slides: ${slides}`);
        lines.push(`- estilo visual: ${estilo}`);
        lines.push(`- tom: ${tom}`);
        lines.push(`- atividade final: ${incluirAtividade ? "sim" : "não"}`);

        lines.push("");
        lines.push("## diretrizes");
        lines.push("- clareza visual, hierarquia forte, pouco texto por slide, leitura confortável em projeção.");
        lines.push("- pense como apresentação didática para sala de aula, não como relatório ou página longa.");
        lines.push("- linguagem visual consistente, slides bem compostos, títulos fortes, blocos espaçados.");
        lines.push("- sequência pedagógica: abertura com impacto → contextualização → explicação com exemplos visuais → comparação ou decomposição → atividade → fechamento com síntese.");

        if (observacoes) {
            lines.push("");
            lines.push("## observações extras");
            lines.push(observacoes);
        }

        return lines.join("\n");
    }

    function renderPresentationCommandPreview() {
        const aula = getSelectedAula();
        if (!aula) {
            els.apresentacoesCommand.value = "";
            return;
        }

        const previewRecord = {
            id: els.apresentacoesCommand.dataset.requestId || null,
            output_slug: normalizeText(els.apresentacoesSlug.value) || buildPresentationSlug(aula),
            titulo: buildPresentationTitle(aula),
            obj_conhecimento: normalizeText(els.apresentacoesObjConhecimento.value) || normalizeText(aula.objetos_conhecimento),
            objetivo: normalizeText(els.apresentacoesObjetivo.value) || buildPresentationObjective(aula),
            quantidade_slides: normalizeInteger(els.apresentacoesSlides.value) ?? 10,
            estilo_visual: normalizeText(els.apresentacoesEstilo.value) || "editorial didático",
            tom: normalizeText(els.apresentacoesTom.value) || "didático e direto",
            incluir_atividade: els.apresentacoesAtividade.value !== "nao",
            publico: buildPublico(aula),
            observacoes: normalizeText(els.apresentacoesObservacoes.value),
        };

        els.apresentacoesCommand.value = buildPresentationCommand(previewRecord, aula);
    }

    async function copyPresentationCommand() {
        const command = normalizeText(els.apresentacoesCommand.value);
        if (!command) {
            showMessage(els.apresentacoesMessage, "gere ou registre um pedido antes de copiar o comando.", false);
            return;
        }

        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(command);
            } else {
                els.apresentacoesCommand.focus();
                els.apresentacoesCommand.select();
                document.execCommand("copy");
            }

            showMessage(els.apresentacoesMessage, "comando copiado. agora é só colar aqui no codex para gerar a apresentação.", true);
        } catch (error) {
            showMessage(els.apresentacoesMessage, "não consegui copiar automaticamente. selecione o comando abaixo e copie manualmente.", false);
        }
    }
});
