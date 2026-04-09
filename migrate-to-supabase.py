"""
Migração dos CSVs da planilha para Supabase.
Uso: python3 migrate-to-supabase.py
"""

import csv
import os

from supabase import create_client

SUPABASE_URL = "https://YOUR_SUPABASE_URL.supabase.co"
SUPABASE_KEY = "YOUR_SUPABASE_KEY"

BASE = os.path.dirname(os.path.abspath(__file__))

FILES = {
    "alunos": os.path.join(BASE, "organização do ano letivo - alunos _ 2026.csv"),
    "turmas": os.path.join(BASE, "organização do ano letivo - turmas _ 2026.csv"),
    "aulas": os.path.join(BASE, "organização do ano letivo - aulas _ 2026.csv"),
    "avaliacoes": os.path.join(BASE, "organização do ano letivo - avaliações _ 2026.csv"),
    "expectativas": os.path.join(BASE, "organização do ano letivo - expectativas de aprendizagem _ 2026.csv"),
    "questoes": os.path.join(BASE, "organização do ano letivo - questões.csv"),
    "desempenhos": os.path.join(BASE, "organização do ano letivo - desempenhos _ 2026.csv"),
    "notas": os.path.join(BASE, "organização do ano letivo - notas _ 1º trimestre _ 2026.csv"),
}


def read_csv(key):
    """Read a CSV file and return list of dicts, skipping empty rows."""
    path = FILES[key]
    with open(path, encoding="utf-8") as f:
        reader = csv.DictReader(f)
        rows = []
        for row in reader:
            # skip rows where all values are empty
            if any(v.strip() for v in row.values()):
                rows.append(row)
        return rows


def slug(text):
    """Simple slug: lowercase, strip, replace spaces with hyphens."""
    return text.strip().lower().replace(" ", "-") if text else None


def disc_id(nome):
    """Map disciplina name to short code."""
    nome = (nome or "").strip().lower()
    mapping = {"geografia": "ge", "sociologia": "so"}
    return mapping.get(nome)


def parse_num(val):
    """Parse a numeric value, return None if empty/invalid."""
    if not val or not val.strip():
        return None
    val = val.strip().replace(",", ".")
    try:
        return float(val)
    except ValueError:
        return None


def parse_int(val):
    n = parse_num(val)
    return int(n) if n is not None else None


# ─── Main migration ───────────────────────────────────────────

def main():
    sb = create_client(SUPABASE_URL, SUPABASE_KEY)

    # ── 1. Escolas ──────────────────────────────────────────
    print("→ escolas")
    escolas_set = set()
    for row in read_csv("turmas"):
        e = row.get("escola", "").strip()
        if e:
            escolas_set.add(e)
    for row in read_csv("aulas"):
        e = row.get("escola", "").strip()
        if e:
            escolas_set.add(e)
    for row in read_csv("avaliacoes"):
        e = row.get("escola", "").strip()
        if e:
            escolas_set.add(e)

    escolas_data = [{"id": slug(e), "nome": e} for e in sorted(escolas_set)]
    if escolas_data:
        sb.table("escolas").upsert(escolas_data).execute()
    print(f"  {len(escolas_data)} escolas")

    # ── 2. Disciplinas ──────────────────────────────────────
    print("→ disciplinas")
    disc_set = set()
    for row in read_csv("turmas"):
        d = row.get("disciplina", "").strip().lower()
        if d:
            disc_set.add(d)
    for row in read_csv("aulas"):
        d = row.get("disciplina", "").strip().lower()
        if d:
            disc_set.add(d)

    disc_data = [{"id": disc_id(d), "nome": d} for d in sorted(disc_set) if disc_id(d)]
    if disc_data:
        sb.table("disciplinas").upsert(disc_data).execute()
    print(f"  {len(disc_data)} disciplinas")

    # ── 3. Turmas ───────────────────────────────────────────
    print("→ turmas")
    turmas_map = {}  # id -> {escola_id, ano, turno}

    # From turmas CSV (authoritative)
    for row in read_csv("turmas"):
        tid = row.get("turma", "").strip()
        if not tid:
            continue
        turmas_map[tid] = {
            "id": tid,
            "escola_id": slug(row.get("escola", "")),
            "ano": row.get("ano", "").strip() or None,
            "turno": row.get("turno", "").strip() or None,
        }

    # From aulas CSV (fill in missing turmas)
    for row in read_csv("aulas"):
        tid = row.get("turma", "").strip()
        if not tid or tid in turmas_map:
            continue
        turmas_map[tid] = {
            "id": tid,
            "escola_id": slug(row.get("escola", "")) if row.get("escola", "").strip() else None,
            "ano": row.get("ano", "").strip().replace(" ano", "") if row.get("ano", "").strip() else None,
            "turno": row.get("turno", "").strip() or None,
        }

    # From notas CSV (more turmas like 71, 72, etc.)
    for row in read_csv("notas"):
        tid = row.get("turma", "").strip()
        if not tid or tid in turmas_map:
            continue
        turmas_map[tid] = {
            "id": tid,
            "escola_id": None,
            "ano": row.get("ano", "").strip() or None,
            "turno": None,
        }

    turmas_data = list(turmas_map.values())
    if turmas_data:
        sb.table("turmas").upsert(turmas_data).execute()
    print(f"  {len(turmas_data)} turmas")

    # ── 4. Alunos ───────────────────────────────────────────
    print("→ alunos")
    alunos_data = []
    for row in read_csv("alunos"):
        aid = row.get("id", "").strip()
        nome = row.get("Aluno", "").strip() or row.get("aluno", "").strip()
        if not aid or not nome:
            continue
        alunos_data.append({
            "id": aid,
            "nome": nome,
            "nome_lower": row.get("aluno", "").strip() or nome.lower(),
            "email": row.get("e-mail", "").strip() or None,
            "token": row.get("token", "").strip() or None,
            "turma_id": row.get("turma", "").strip() or None,
        })

    if alunos_data:
        sb.table("alunos").upsert(alunos_data).execute()
    print(f"  {len(alunos_data)} alunos")

    # ── 5. Avaliações ───────────────────────────────────────
    print("→ avaliacoes")
    avs_map = {}  # código -> {id, nome, peso, disciplina_id, anexo}

    # From avaliações CSV
    for row in read_csv("avaliacoes"):
        code = row.get("código", "").strip()
        if not code:
            continue
        d = disc_id(row.get("disiciplina", "") or row.get("disciplina", ""))
        avs_map[code] = {
            "id": code,
            "nome": row.get("nome", "").strip() or None,
            "peso": parse_num(row.get("peso")),
            "disciplina_id": d,
            "anexo": row.get("anexo", "").strip() or None,
        }

    # From notas CSV (richer metadata)
    for row in read_csv("notas"):
        d = disc_id(row.get("disciplina", ""))
        for i in range(1, 5):
            code = row.get(f"código av. {i}", "").strip()
            if not code:
                continue
            if code not in avs_map:
                avs_map[code] = {
                    "id": code,
                    "nome": row.get(f"nome av. {i}", "").strip() or None,
                    "peso": parse_num(row.get(f"peso av. {i}")),
                    "disciplina_id": d,
                    "anexo": row.get(f"anexo av. {i}", "").strip() or None,
                }

    avs_data = list(avs_map.values())
    if avs_data:
        sb.table("avaliacoes").upsert(avs_data).execute()
    print(f"  {len(avs_data)} avaliacoes")

    # ── 5b. Avaliações ↔ Turmas ────────────────────────────
    print("→ avaliacoes_turmas")
    avt_data = []
    avt_seen = set()

    for row in read_csv("avaliacoes"):
        code = row.get("código", "").strip()
        tid = row.get("turma", "").strip()
        if not code or not tid:
            continue
        key = (code, tid)
        if key in avt_seen:
            continue
        avt_seen.add(key)
        avt_data.append({
            "avaliacao_id": code,
            "turma_id": tid,
            "data_oferecimento": row.get("data ofer.", "").strip() or None,
            "data_devolucao": row.get("data dev.", "").strip() or None,
        })

    # Also from notas CSV
    for row in read_csv("notas"):
        tid = row.get("turma", "").strip()
        if not tid:
            continue
        for i in range(1, 5):
            code = row.get(f"código av. {i}", "").strip()
            if not code:
                continue
            key = (code, tid)
            if key in avt_seen:
                continue
            avt_seen.add(key)
            avt_data.append({
                "avaliacao_id": code,
                "turma_id": tid,
                "data_oferecimento": row.get(f"data av. {i}", "").strip() or None,
                "data_devolucao": None,
            })

    if avt_data:
        sb.table("avaliacoes_turmas").upsert(avt_data).execute()
    print(f"  {len(avt_data)} vínculos avaliação↔turma")

    # ── 6. Expectativas ─────────────────────────────────────
    print("→ expectativas")
    exp_data = []
    for row in read_csv("expectativas"):
        eid = row.get("expectativa", "").strip()
        if not eid:
            continue
        exp_data.append({
            "id": eid,
            "descricao": None,
            "disciplina_id": disc_id("geografia") if eid.startswith("ge") else disc_id("sociologia") if eid.startswith("so") else None,
            "avaliacao_id": row.get("avaliação", "").strip() or None,
        })

    if exp_data:
        sb.table("expectativas").upsert(exp_data).execute()
    print(f"  {len(exp_data)} expectativas")

    # ── 7. Questões ─────────────────────────────────────────
    print("→ questoes")
    q_data = []
    for row in read_csv("questoes"):
        qid = row.get("código", "").strip()
        if not qid:
            continue
        # Find linked expectativa
        exp_id = None
        for erow in read_csv("expectativas"):
            if erow.get("questão externa", "").strip() == qid:
                exp_id = erow.get("expectativa", "").strip()
                break
        q_data.append({
            "id": qid,
            "expectativa_id": exp_id,
            "conteudo": row.get("conteúdo(s)", "").strip() or None,
            "tipo": row.get("tipo", "").strip() or None,
            "nivel": row.get("nível", "").strip() or None,
        })

    if q_data:
        sb.table("questoes").upsert(q_data).execute()
    print(f"  {len(q_data)} questões")

    # ── 8. Aulas ────────────────────────────────────────────
    print("→ aulas")
    aulas_data = []
    for row in read_csv("aulas"):
        tid = row.get("turma", "").strip()
        data = row.get("data", "").strip()
        if not tid and not data:
            continue
        d = disc_id(row.get("disciplina", ""))
        escola = slug(row.get("escola", "")) if row.get("escola", "").strip() else None
        aulas_data.append({
            "codigo": row.get("código", "").strip() or None,
            "data": data or None,
            "escola_id": escola,
            "disciplina_id": d,
            "turma_id": tid or None,
            "ano": row.get("ano", "").strip().replace(" ano", "") or None,
            "periodos": parse_int(row.get("períodos")),
            "tema": row.get("tema", "").strip() or None,
            "objetos_conhecimento": row.get("objetos do conhecimento", "").strip() or None,
            "expectativas": row.get("expectativas", "").strip() or None,
            "avaliacao_ref": row.get("avaliação", "").strip() or None,
            "material": row.get("material", "").strip() or None,
            "parecer": row.get("parecer", "").strip() or None,
            "observacao": row.get("observação", "").strip() or None,
        })

    # Insert in batches of 50 (aulas can be many)
    for i in range(0, len(aulas_data), 50):
        batch = aulas_data[i:i + 50]
        sb.table("aulas").insert(batch).execute()
    print(f"  {len(aulas_data)} aulas")

    # ── 9. Notas ────────────────────────────────────────────
    print("→ notas")
    notas_data = []
    notas_seen = set()

    for row in read_csv("notas"):
        aid = row.get("id", "").strip()
        if not aid or aid == "#N/A":
            continue
        d = disc_id(row.get("disciplina", ""))

        for i in range(1, 5):
            code = row.get(f"código av. {i}", "").strip()
            grade = parse_num(row.get(f"avaliação {i}"))
            if not code or grade is None:
                continue
            key = (aid, code)
            if key in notas_seen:
                continue
            notas_seen.add(key)
            notas_data.append({
                "aluno_id": aid,
                "avaliacao_id": code,
                "disciplina_id": d,
                "nota": grade,
            })

    for i in range(0, len(notas_data), 50):
        batch = notas_data[i:i + 50]
        sb.table("notas").insert(batch).execute()
    print(f"  {len(notas_data)} notas")

    # ── 10. Resultados trimestrais ──────────────────────────
    print("→ resultados_trimestrais")
    res_data = []
    res_seen = set()

    for row in read_csv("notas"):
        aid = row.get("id", "").strip()
        if not aid or aid == "#N/A":
            continue
        d = disc_id(row.get("disciplina", ""))
        key = (aid, 1, 2026, d)
        if key in res_seen:
            continue
        res_seen.add(key)

        consolidado = parse_num(row.get("cons. avs.-p"))
        eac = parse_num(row.get("eac"))
        tendencia = row.get(">/<", "").strip() or None
        nota_sem_eac = parse_num(row.get("nota s/ eac"))
        nota_final = parse_num(row.get("nota final"))
        media_final = row.get("média final", "").strip() or None
        resumo = row.get("resumo", "").strip() or None
        obs = row.get("observações", "").strip() or None

        # Skip if no meaningful data
        if all(v is None for v in [consolidado, eac, nota_final]):
            continue

        res_data.append({
            "aluno_id": aid,
            "trimestre": 1,
            "ano_letivo": 2026,
            "disciplina_id": d,
            "eac": eac,
            "nota_final": nota_final,
            "media_final": media_final,
            "resumo": resumo,
            "observacoes": obs,
        })

    for i in range(0, len(res_data), 50):
        batch = res_data[i:i + 50]
        sb.table("resultados_trimestrais").insert(batch).execute()
    print(f"  {len(res_data)} resultados trimestrais")

    # ── 11. Desempenho por expectativa ─────────────────────
    print("→ desempenho_expectativas")
    desemp_data = []
    desemp_seen = set()

    # Carrega mapa expectativa -> (avaliacao_id, disciplina_id)
    exp_map = {}
    for row in read_csv("expectativas"):
        eid = row.get("expectativa", "").strip()
        av = row.get("avaliação", "").strip()
        if eid:
            d = disc_id("geografia") if eid.startswith("ge") else disc_id("sociologia") if eid.startswith("so") else None
            exp_map[eid] = {"avaliacao_id": av or None, "disciplina_id": d}

    # Para cada aluno, cruza notas com expectativas da mesma avaliação
    for row in read_csv("notas"):
        aid = row.get("id", "").strip()
        if not aid or aid == "#N/A":
            continue
        d = disc_id(row.get("disciplina", ""))

        for i in range(1, 5):
            code = row.get(f"código av. {i}", "").strip()
            grade = parse_num(row.get(f"avaliação {i}"))
            if not code or grade is None:
                continue

            # Encontra expectativas vinculadas a esta avaliação
            for eid, info in exp_map.items():
                if info["avaliacao_id"] == code and info["disciplina_id"] == d:
                    key = (aid, eid, 1, 2026)
                    if key in desemp_seen:
                        continue
                    desemp_seen.add(key)
                    desemp_data.append({
                        "aluno_id": aid,
                        "expectativa_id": eid,
                        "trimestre": 1,
                        "ano_letivo": 2026,
                        "disciplina_id": d,
                        "alcancado": grade > 0,
                        "nota": grade,
                    })

    for i in range(0, len(desemp_data), 50):
        batch = desemp_data[i:i + 50]
        sb.table("desempenho_expectativas").insert(batch).execute()
    print(f"  {len(desemp_data)} desempenhos por expectativa")

    print("\n✓ migração concluída")


if __name__ == "__main__":
    main()
