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

def classificar_questao(questao):
    texto_apoio = questao.get('texto_apoio', '') or ''
    comando = questao.get('comando', '') or ''
    alternativas = questao.get('alternativas', '') or ''
    referencia = questao.get('referencia', '') or ''
    
    # Juntar todo o texto para análise
    texto_completo = f"{texto_apoio} {comando} {alternativas} {referencia}".lower()
    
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
    
    tema_principal = ""
    conteudo_especifico = ""
    
    # Termos por eixo
    termos_eixo4 = ['relevo', 'clima', 'vegetação', 'solo', 'hidrográfica', 'bacia',
                   'cordilheira', 'montanha', 'tectônica', 'placa', 'vulcão', 'terremoto',
                   'erosão', 'intemperismo', 'geleira', 'floresta', 'amazônia', 'mata atlântica',
                   'cerrado', 'caatinga', 'pampa', 'pantanal', 'bioma', 'ecossistema',
                   'impacto ambiental', 'sustentabilidade', 'recursos naturais',
                   'mudança climática', 'efeito estufa', 'camada de ozônio',
                   'ilha de calor', 'chuva ácida']
    
    termos_eixo5 = ['mapa', 'cartografia', 'projeção', 'escala', 'coordenada', 'latitude',
                   'longitude', 'meridiano', 'paralelo', 'gps', 'sig', 'sensoriamento remoto',
                   'imagem de satélite', 'representação espacial', 'fuso horário']
    
    termos_eixo3 = ['capitalismo', 'socialismo', 'feudalismo', 'escravismo', 'industrialização',
                   'fordismo', 'toyotismo', 'globalização', 'tecnologia', 'produção',
                   'trabalho', 'emprego', 'sindicato', 'greve', 'economia', 'mercado',
                   'café', 'cana-de-açúcar', 'mineração', 'borracha', 'agronegócio',
                   'agricultura familiar', 'reforma agrária', 'latifúndio']
    
    termos_eixo2 = ['cidadania', 'democracia', 'política', 'estado', 'direito', 'constituição',
                   'revolução', 'guerra', 'imperialismo', 'colonialismo', 'independência',
                   'república', 'monarquia', 'ditadura', 'totalitarismo', 'nazismo', 'fascismo',
                   'comunismo', 'guerra fria', 'união soviética', 'estados unidos',
                   'américa latina', 'brasil imperial', 'estado novo', 'direitos civis',
                   'movimento social', 'migração', 'imigração', 'vida urbana', 'segregação']
    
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
        eixo_max = 1
    
    tema_principal = eixos[eixo_max - 1]
    
    # Classificação refinada por conteúdo específico
    if eixo_max == 4:  # Domínios Naturais
        if any(t in texto_completo for t in ['relevo', 'montanha', 'cordilheira', 'tectônica', 'placa', 'topografia']):
            conteudo_especifico = "Estruturas do Relevo e Agentes Modeladores"
        elif any(t in texto_completo for t in ['clima', 'atmosfera', 'temperatura', 'chuva', 'dinâmica atmosférica']):
            conteudo_especifico = "Dinâmica Atmosférica e Classificação Climática"
        elif any(t in texto_completo for t in ['vegetação', 'floresta', 'bioma', 'cerrado', 'caatinga', 'mata atlântica']):
            conteudo_especifico = "Domínios da Vegetação no Brasil e no Mundo"
        elif any(t in texto_completo for t in ['água', 'rio', 'bacia', 'hidrográfica', 'recurso hídrico']):
            conteudo_especifico = "Recursos Hídricos e Bacias Hidrográficas"
        elif any(t in texto_completo for t in ['impacto', 'ambiental', 'preservação', 'conservação', 'proteção']):
            conteudo_especifico = "Impacto Ambiental das Atividades Econômicas no Brasil"
        elif any(t in texto_completo for t in ['sustentabilidade', 'sustentável']):
            conteudo_especifico = "Conceito de Sustentabilidade (Origem e Evolução)"
        elif any(t in texto_completo for t in ['unidade de conservação', 'uc', 'corredor ecológico']):
            conteudo_especifico = "Unidades de Conservação e Corredores Ecológicos"
        elif any(t in texto_completo for t in ['zoneamento', 'zoe']):
            conteudo_especifico = "Zoneamento Ecológico e Econômico"
        elif any(t in texto_completo for t in ['ozônio', 'camada de ozonio']):
            conteudo_especifico = "Destruição da Camada de Ozônio"
        elif any(t in texto_completo for t in ['ilha de calor', 'chuva ácida']):
            conteudo_especifico = "Fenômenos Urbanos: Ilhas de Calor e Chuva Ácida"
        else:
            conteudo_especifico = "Relação Homem-Natureza e Apropriação de Recursos"
    
    elif eixo_max == 5:  # Representação Espacial
        if any(t in texto_completo for t in ['mapa', 'cartográfico', 'temático', 'físico', 'político']):
            conteudo_especifico = "Leitura de Mapas Temáticos, Físicos e Políticos"
        elif any(t in texto_completo for t in ['gps', 'sig', 'sensoriamento', 'satélite', 'gnss']):
            conteudo_especifico = "Tecnologias Modernas aplicadas à Cartografia (SIG, Sensoriamento Remoto, GPS)"
        elif any(t in texto_completo for t in ['projeção', 'mercator', 'peters', 'cilíndrica']):
            conteudo_especifico = "Projeções Cartográficas"
        else:
            conteudo_especifico = "Projeções Cartográficas"
    
    elif eixo_max == 3:  # Estruturas Produtivas
        if any(t in texto_completo for t in ['café', 'cafeeira', 'cafeicultura']):
            conteudo_especifico = "Economia Cafeeira"
        elif any(t in texto_completo for t in ['açúcar', 'cana', 'engenho', 'açucareira']):
            conteudo_especifico = "Economia Açucareira no Brasil Colonial"
        elif any(t in texto_completo for t in ['mineração', 'ouro', 'diamante', 'mineradora']):
            conteudo_especifico = "Mineração no Período Colonial Brasileiro"
        elif any(t in texto_completo for t in ['industrialização', 'indústria', 'fábrica', 'fabril']):
            conteudo_especifico = "Industrialização Brasileira"
        elif any(t in texto_completo for t in ['globalização', 'telecomunicação', 'tecnologia da informação']):
            conteudo_especifico = "Globalização e Novas Tecnologias de Telecomunicação"
        elif any(t in texto_completo for t in ['trabalhista', 'clt', 'sindicato', 'greve', 'emprego']):
            conteudo_especifico = "Transformações Sociais e Trabalhistas no Brasil"
        elif any(t in texto_completo for t in ['agronegócio', 'commodity', 'exportação agrícola']):
            conteudo_especifico = "Agronegócio"
        elif any(t in texto_completo for t in ['agricultura familiar', 'pequeno produtor', 'assentamento']):
            conteudo_especifico = "Agricultura Familiar"
        elif any(t in texto_completo for t in ['fordismo', 'taylorismo', 'toyotismo', 'produção industrial']):
            conteudo_especifico = "Modelos de Produção: Fordismo e Toyotismo"
        elif any(t in texto_completo for t in ['urbano', 'urbanização', 'cidade', 'metrópole']):
            conteudo_especifico = "Urbanização Brasileira"
        elif any(t in texto_completo for t in ['campo', 'rural', 'latifúndio', 'terra']):
            conteudo_especifico = "Produção e Transformação dos Espaços Agrários"
        else:
            conteudo_especifico = "Capitalismo (Origem e Evolução)"
    
    elif eixo_max == 2:  # Organização Social e Política
        if any(t in texto_completo for t in ['atenas', 'ateniense', 'grécia antiga', 'polis', 'ágora']):
            conteudo_especifico = "Cidadania e Democracia na Antiguidade"
        elif any(t in texto_completo for t in ['guerra mundial', 'primeira guerra', 'segunda guerra', 'i guerra', 'ii guerra']):
            conteudo_especifico = "Primeira e Segunda Guerra Mundial"
        elif any(t in texto_completo for t in ['guerra fria', 'cortina de ferro', 'eua vs urss']):
            conteudo_especifico = "Guerra Fria"
        elif any(t in texto_completo for t in ['nazismo', 'fascismo', 'hitler', 'mussolini', 'totalitário']):
            conteudo_especifico = "Sistemas Totalitários na Europa (Nazi-fascismo, Franquismo, Salazarismo e Stalinismo)"
        elif any(t in texto_completo for t in ['ditadura', 'regime militar', 'autoritário', 'stalin']):
            conteudo_especifico = "Ditaduras Políticas na América Latina ou Sistemas Totalitários"
        elif any(t in texto_completo for t in ['império brasileiro', 'd. pedro', 'independência do brasil']):
            conteudo_especifico = "Construção da Nação Brasileira"
        elif any(t in texto_completo for t in ['brasil imperial', 'segundo reinado', 'primeiro reinado']):
            conteudo_especifico = "Grupos Sociais em Conflito no Brasil Imperial"
        elif any(t in texto_completo for t in ['migração', 'migrante', 'nordestino', 'êxodo']):
            conteudo_especifico = "Migração, Imigração e Emigração no Brasil (Séculos XIX e XX)"
        elif any(t in texto_completo for t in ['vida urbana', 'rede urbana', 'hierarquia urbana', 'metrópole']):
            conteudo_especifico = "Vida Urbana: Redes e Hierarquia das Cidades"
        elif any(t in texto_completo for t in ['segregação', 'favela', 'periferia', 'desigualdade']):
            conteudo_especifico = "Pobreza e Segregação Espacial Urbana"
        elif any(t in texto_completo for t in ['constituição', 'direitos sociais', 'cf88', 'cidadania']):
            conteudo_especifico = "Direitos Sociais nas Constituições Brasileiras"
        elif any(t in texto_completo for t in ['política afirmativa', 'ação afirmativa', 'cotas']):
            conteudo_especifico = "Políticas Afirmativas"
        elif any(t in texto_completo for t in ['organismo multilateral', 'onu', 'fmi', 'banco mundial']):
            conteudo_especifico = "Organismos Multilaterais (Séculos XX e XXI)"
        else:
            conteudo_especifico = "Estado e Direitos do Cidadão na Idade Moderna"
    
    elif eixo_max == 1:  # Diversidade Cultural
        if any(t in texto_completo for t in ['indígena', 'índio', 'yanomami', 'ameríndio', 'nativo americano']):
            if any(t in texto_completo for t in ['conflito', 'resistência', 'violência']):
                conteudo_especifico = "Conflitos entre Europeus e Indígenas na América Colonial"
            else:
                conteudo_especifico = "História dos Povos Indígenas"
        elif any(t in texto_completo for t in ['africano', 'negro', 'escravidão', 'quilombo', 'escravo']):
            if any(t in texto_completo for t in ['resistência', 'quilombo', 'mocambo']):
                conteudo_especifico = "Formas de Resistência Africana na América"
            else:
                conteudo_especifico = "Escravidão na América"
        elif any(t in texto_completo for t in ['gênero', 'mulher', 'feminino', 'masculino']):
            conteudo_especifico = "Diversidade Cultural no Brasil"
        elif any(t in texto_completo for t in ['impressionismo', 'renascimento', 'barroco', 'modernismo', 'movimento artístico']):
            conteudo_especifico = "Movimentos Culturais no Mundo Ocidental"
        elif any(t in texto_completo for t in ['conquista', 'américa', 'colombo', 'descobrimento']):
            conteudo_especifico = "A Conquista da América"
        elif any(t in texto_completo for t in ['patrimônio', 'imaterial', 'material', 'cultura']):
            conteudo_especifico = "Patrimônio Cultural"
        else:
            conteudo_especifico = "Formação Sócio-cultural Brasileira"
    
    # Criar resumo curto
    resumo_curto = f"Questão sobre {conteudo_especifico} que avalia compreensão de conceitos relacionados ao tema."
    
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
        if i < 10:
            print(f"Questão {i+1}: {classificacao['tema_principal'][:50]}... - {classificacao['conteudo_especifico']}")
    except Exception as e:
        print(f"Erro na questão {i+1}: {e}")
        continue

# Salvar resultados
with open('/workspace/questoes_classificadas.json', 'w', encoding='utf-8') as f:
    json.dump(resultados, f, ensure_ascii=False, indent=2)

print(f"\nTotal de questões classificadas: {len(resultados)}")
print("Arquivo salvo em: /workspace/questoes_classificadas.json")

# Estatísticas
from collections import Counter
temas = Counter([r['tema_principal'] for r in resultados])
print("\nDistribuição por Tema Principal:")
for tema, count in sorted(temas.items(), key=lambda x: -x[1]):
    print(f"  {tema}: {count}")
