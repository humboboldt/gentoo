import json
import re

# Carregar questões
with open('/workspace/questoes_rows.json', 'r', encoding='utf-8') as f:
    questoes = json.load(f)

# Eixos temáticos principais
eixos = [
    "Diversidade Cultural, Conflitos e Vida em Sociedade",
    "Formas de Organização Social, Movimentos Sociais, Pensamento Político e Ação do Estado",
    "Características e Transformações das Estruturas Produtivas",
    "Os Domínios Naturais e a Relação do Ser Humano com o Ambiente",
    "Representação Espacial"
]

# Mapeamento de palavras-chave para classificação
def classificar_questao(questao):
    texto_apoio = questao.get('texto_apoio', '') or ''
    comando = questao.get('comando', '') or ''
    alternativas = questao.get('alternativas', '') or ''
    referencia = questao.get('referencia', '') or ''
    
    # Juntar todo o texto para análise
    texto_completo = f"{texto_apoio} {comando} {alternativas} {referencia}".lower()
    
    disciplina = questao.get('disciplina', 'ciencias-humanas')
    
    # Determinar disciplinas
    disciplinas = ["História"]
    
    # Detectar Geografia
    termos_geografia = ['relevo', 'clima', 'vegetação', 'solo', 'hidrográfica', 'bacia', 
                       'cordilheira', 'montanha', 'planície', 'planalto', 'depressão',
                       'cartografia', 'mapa', 'projeção', 'escala', 'coordenada',
                       'urbano', 'cidade', 'metrópole', 'região', 'território',
                       'ambiente', 'ecossistema', 'bioma', 'floresta', 'amazônia',
                       'tectônica', 'placa', 'vulcão', 'terremoto', 'erosão',
                       'agricultura', 'agronegócio', 'rural', 'campo']
    
    # Detectar Sociologia/Filosofia
    termos_sociologia_filosofia = ['cidadania', 'democracia', 'política', 'estado',
                                   'direito', 'constituição', 'movimento social',
                                   'ideologia', 'filosofia', 'niilismo', 'existencialismo',
                                   'cultura', 'identidade', 'gênero', 'raça', 'etnia',
                                   'desigualdade', 'segregação', 'exclusão']
    
    tem_geografia = any(termo in texto_completo for termo in termos_geografia)
    tem_soc_fil = any(termo in texto_completo for termo in termos_sociologia_filosofia)
    
    if tem_geografia:
        disciplinas.append("Geografia")
    if tem_soc_fil and len(disciplinas) < 2:
        disciplinas.append("Sociologia")
    
    # Remover duplicatas e limitar a 2
    disciplinas = list(dict.fromkeys(disciplinas))[:2]
    
    interdisciplinar = len(disciplinas) > 1
    
    # Classificação por tema principal e conteúdo específico
    tema_principal = ""
    conteudo_especifico = ""
    resumo_curto = ""
    
    # Análise baseada em palavras-chave para cada eixo
    
    # Eixo 4: Domínios Naturais
    termos_eixo4 = ['relevo', 'clima', 'vegetação', 'solo', 'hidrográfica', 'bacia',
                   'cordilheira', 'montanha', 'tectônica', 'placa', 'vulcão', 'terremoto',
                   'erosão', 'intemperismo', 'geleira', 'floresta', 'amazônia', 'mata atlântica',
                   'cerrado', 'caatinga', 'pampa', 'pantanal', 'bioma', 'ecossistema',
                   'impacto ambiental', 'sustentabilidade', 'recursos naturais',
                   'mudança climática', 'efeito estufa', 'camada de ozônio',
                   'ilha de calor', 'chuva ácida', 'água', 'rio', 'oceano']
    
    # Eixo 5: Representação Espacial
    termos_eixo5 = ['mapa', 'cartografia', 'projeção', 'escala', 'coordenada', 'latitude',
                   'longitude', 'meridiano', 'paralelo', 'gps', 'sig', 'sensoriamento remoto',
                   'imagem de satélite', 'representação espacial', 'fuso horário']
    
    # Eixo 3: Estruturas Produtivas
    termos_eixo3 = ['capitalismo', 'socialismo', 'feudalismo', 'escravismo', 'industrialização',
                   'fordismo', 'toyotismo', 'globalização', 'tecnologia', 'produção',
                   'trabalho', 'emprego', 'sindicato', 'greve', 'economia', 'mercado',
                   'café', 'cana-de-açúcar', 'mineração', 'borracha', 'agronegócio',
                   'agricultura familiar', 'reforma agrária', 'latifúndio']
    
    # Eixo 2: Organização Social e Política
    termos_eixo2 = ['cidadania', 'democracia', 'política', 'estado', 'direito', 'constituição',
                   'revolução', 'guerra', 'imperialismo', 'colonialismo', 'independência',
                   'república', 'monarquia', 'ditadura', 'totalitarismo', 'nazismo', 'fascismo',
                   'comunismo', 'guerra fria', 'união soviética', 'estados unidos',
                   'américa latina', 'brasil imperial', 'estado novo', 'direitos civis',
                   'movimento social', 'migração', 'imigração', 'vida urbana', 'segregação']
    
    # Eixo 1: Diversidade Cultural
    termos_eixo1 = ['cultura', 'patrimônio', 'diversidade cultural', 'indígena', 'índio',
                   'africano', 'negro', 'escravidão', 'quilombo', 'resistência',
                   'conquista da américa', 'formação cultural', 'movimento cultural',
                   'arte', 'religião', 'tradição', 'folclore', 'identidade', 'gênero',
                   'mulher', 'minorias', 'preconceito', 'discriminação']
    
    # Contar ocorrências de cada eixo
    contagem_eixos = {
        1: sum(1 for t in termos_eixo1 if t in texto_completo),
        2: sum(1 for t in termos_eixo2 if t in texto_completo),
        3: sum(1 for t in termos_eixo3 if t in texto_completo),
        4: sum(1 for t in termos_eixo4 if t in texto_completo),
        5: sum(1 for t in termos_eixo5 if t in texto_completo)
    }
    
    # Selecionar eixo com maior pontuação
    eixo_max = max(contagem_eixos, key=contagem_eixos.get)
    
    if contagem_eixos[eixo_max] == 0:
        # Default para História se não houver palavras-chave fortes
        eixo_max = 1
    
    tema_principal = eixos[eixo_max - 1]
    
    # Definir conteúdo específico baseado no eixo e nas palavras-chave
    if eixo_max == 4:  # Domínios Naturais
        if any(t in texto_completo for t in ['relevo', 'montanha', 'cordilheira', 'tectônica', 'placa']):
            conteudo_especifico = "Estruturas do Relevo e Agentes Modeladores (Brasil/Mundo)"
        elif any(t in texto_completo for t in ['clima', 'atmosfera', 'temperatura', 'chuva']):
            conteudo_especifico = "Dinâmica Atmosférica e Classificação Climática"
        elif any(t in texto_completo for t in ['vegetação', 'floresta', 'bioma', 'cerrado', 'caatinga']):
            conteudo_especifico = "Domínios da Vegetação no Brasil e no Mundo"
        elif any(t in texto_completo for t in ['água', 'rio', 'bacia', 'hidrográfica']):
            conteudo_especifico = "Recursos Hídricos e Bacias Hidrográficas"
        elif any(t in texto_completo for t in ['impacto', 'ambiental', 'sustentabilidade', 'recursos']):
            conteudo_especifico = "Impacto Ambiental das Atividades Econômicas no Brasil"
        else:
            conteudo_especifico = "Relação Homem-Natureza e Apropriação de Recursos"
    
    elif eixo_max == 5:  # Representação Espacial
        if any(t in texto_completo for t in ['mapa', 'projeção', 'escala']):
            conteudo_especifico = "Leitura de Mapas Temáticos, Físicos e Políticos"
        elif any(t in texto_completo for t in ['gps', 'sig', 'sensoriamento', 'satélite']):
            conteudo_especifico = "Tecnologias Modernas aplicadas à Cartografia"
        else:
            conteudo_especifico = "Projeções Cartográficas"
    
    elif eixo_max == 3:  # Estruturas Produtivas
        if any(t in texto_completo for t in ['café', 'cafeeira']):
            conteudo_especifico = "Economia Cafeeira (Brasil)"
        elif any(t in texto_completo for t in ['açúcar', 'cana', 'engenho']):
            conteudo_especifico = "Economia Açucareira no Brasil Colonial"
        elif any(t in texto_completo for t in ['mineração', 'ouro', 'diamante']):
            conteudo_especifico = "Mineração no Período Colonial Brasileiro"
        elif any(t in texto_completo for t in ['industrialização', 'indústria', 'fábrica']):
            conteudo_especifico = "Industrialização Brasileira"
        elif any(t in texto_completo for t in ['globalização', 'tecnologia', 'telecomunicação']):
            conteudo_especifico = "Globalização e Novas Tecnologias de Telecomunicação"
        elif any(t in texto_completo for t in ['trabalho', 'emprego', 'sindicato', 'greve']):
            conteudo_especifico = "Transformações Sociais e Trabalhistas no Brasil"
        elif any(t in texto_completo for t in ['agronegócio', 'agricultura', 'rural', 'campo']):
            conteudo_especifico = "Agronegócio e Agricultura Familiar (Brasil)"
        else:
            conteudo_especifico = "Capitalismo (Origem e Evolução)"
    
    elif eixo_max == 2:  # Organização Social e Política
        if any(t in texto_completo for t in ['cidadania', 'democracia', 'atenas', 'grécia']):
            conteudo_especifico = "Cidadania e Democracia na Antiguidade"
        elif any(t in texto_completo for t in ['guerra', 'mundial', 'primeira', 'segunda']):
            conteudo_especifico = "Primeira e Segunda Guerra Mundial"
        elif any(t in texto_completo for t in ['guerra fria', 'união soviética', 'eua']):
            conteudo_especifico = "Guerra Fria"
        elif any(t in texto_completo for t in ['ditadura', 'totalitário', 'nazismo', 'fascismo']):
            conteudo_especifico = "Sistemas Totalitários na Europa ou Ditaduras na América Latina"
        elif any(t in texto_completo for t in ['brasil imperial', 'império', 'independência']):
            conteudo_especifico = "Construção da Nação Brasileira ou Grupos Sociais em Conflito no Brasil Imperial"
        elif any(t in texto_completo for t in ['migração', 'imigração', 'migrante']):
            conteudo_especifico = "Migração, Imigração e Emigração no Brasil (Séculos XIX e XX)"
        elif any(t in texto_completo for t in ['vida urbana', 'cidade', 'segregação']):
            conteudo_especifico = "Vida Urbana: Redes e Hierarquia das Cidades ou Pobreza e Segregação Espacial Urbana"
        elif any(t in texto_completo for t in ['direitos', 'constituição', 'cidadania']):
            conteudo_especifico = "Direitos Sociais nas Constituições Brasileiras"
        else:
            conteudo_especifico = "Estado e Direitos do Cidadão na Idade Moderna"
    
    elif eixo_max == 1:  # Diversidade Cultural
        if any(t in texto_completo for t in ['indígena', 'índio', 'yanomami', 'ameríndio']):
            conteudo_especifico = "História dos Povos Indígenas ou Conflitos entre Europeus e Indígenas"
        elif any(t in texto_completo for t in ['africano', 'negro', 'escravidão', 'quilombo']):
            conteudo_especifico = "Escravidão na América ou O Negro na Formação da Sociedade Brasileira"
        elif any(t in texto_completo for t in ['cultura', 'patrimônio', 'imaterial']):
            conteudo_especifico = "Cultura Material e Imaterial ou Patrimônio Cultural"
        elif any(t in texto_completo for t in ['gênero', 'mulher', 'feminino']):
            conteudo_especifico = "Diversidade Cultural no Brasil (Questões de Gênero)"
        elif any(t in texto_completo for t in ['arte', 'impressionismo', 'renascimento', 'movimento']):
            conteudo_especifico = "Movimentos Culturais no Mundo Ocidental"
        elif any(t in texto_completo for t in ['conquista', 'américa', 'colombo']):
            conteudo_especifico = "A Conquista da América"
        else:
            conteudo_especifico = "Formação Sócio-cultural Brasileira"
    
    # Criar resumo curto
    resumo_curto = f"Questão sobre {conteudo_especifico.split('(')[0].strip()} que avalia compreensão de conceitos históricos/geográficos relacionados ao tema."
    
    return {
        "id_questao": questao['id'],
        "disciplinas": disciplinas,
        "interdisciplinar": interdisciplinar,
        "tema_principal": tema_principal,
        "conteudo_especifico": conteudo_especifico,
        "resumo_curto": resumo_curto
    }

# Processar todas as questões
resultados = []
for i, questao in enumerate(questoes):
    try:
        classificacao = classificar_questao(questao)
        resultados.append(classificacao)
        if i < 5:  # Mostrar primeiras 5 para verificação
            print(f"Questão {i+1}: {classificacao['tema_principal']} - {classificacao['conteudo_especifico']}")
    except Exception as e:
        print(f"Erro na questão {i+1}: {e}")
        continue

# Salvar resultados
with open('/workspace/questoes_classificadas.json', 'w', encoding='utf-8') as f:
    json.dump(resultados, f, ensure_ascii=False, indent=2)

print(f"\nTotal de questões classificadas: {len(resultados)}")
print("Arquivo salvo em: /workspace/questoes_classificadas.json")
