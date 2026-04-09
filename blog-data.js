(function () {
  const YEARS = [
    { id: "6ef", label: "6 ano do ensino fundamental" },
    { id: "7ef", label: "7 ano do ensino fundamental" },
    { id: "8ef", label: "8 ano do ensino fundamental" },
    { id: "9ef", label: "9 ano do ensino fundamental" },
    { id: "1em", label: "1 ano do ensino medio" },
    { id: "2em", label: "2 ano do ensino medio" },
    { id: "3em", label: "3 ano do ensino medio" }
  ];

  const POSTS = [
    {
      id: "6ef-cartografia-orientacao",
      title: "cartografia: orientacao e leitura de mapas",
      date: "2026-02-12",
      yearId: "6ef",
      theme: "cartografia",
      excerpt:
        "introducao aos elementos basicos do mapa, com foco em legenda, escala e orientacao espacial.",
      content: [
        {
          heading: "visao geral",
          paragraphs: [
            "nesta postagem, os estudantes revisam os componentes essenciais de um mapa e praticam como localizar pontos usando referencia de direcao.",
            "a aula trabalha comparacao entre mapas do bairro, da cidade e do pais para mostrar como a escala altera o nivel de detalhe." 
          ]
        },
        {
          heading: "atividade em sala",
          list: [
            "identificar titulo, legenda, rosa dos ventos e escala em mapas impressos.",
            "localizar tres pontos de referencia da escola e descrever seu trajeto.",
            "produzir um pequeno croqui da sala com legenda propria."
          ]
        },
        {
          heading: "material de apoio",
          paragraphs: [
            "mapa politico do brasil em folha a4.",
            "folha quadriculada para construcao de croqui e orientacao espacial."
          ]
        }
      ]
    },
    {
      id: "6ef-hidrografia-bacias",
      title: "hidrografia do brasil: principais bacias",
      date: "2026-03-01",
      yearId: "6ef",
      theme: "hidrografia",
      excerpt:
        "estudo introdutorio das bacias hidrograficas brasileiras e da importancia da agua para o territorio.",
      content: [
        {
          heading: "foco da aula",
          paragraphs: [
            "a proposta apresenta as bacias amazonica, tocantins-araguaia, sao francisco e parana, destacando localizacao e usos.",
            "os estudantes analisam como relevo e clima influenciam a disponibilidade de agua em cada regiao."
          ]
        },
        {
          heading: "pergunta norteadora",
          paragraphs: [
            "como as caracteristicas fisicas do territorio ajudam a explicar a distribuicao da agua no brasil?"
          ]
        },
        {
          heading: "atividade sugerida",
          list: [
            "marcar no mapa mudo as quatro bacias estudadas.",
            "criar uma tabela com usos da agua: energia, transporte e abastecimento.",
            "registrar um exemplo de problema ambiental ligado a recursos hidricos."
          ]
        }
      ]
    },
    {
      id: "7ef-clima-massas-ar",
      title: "clima do brasil e massas de ar",
      date: "2026-02-18",
      yearId: "7ef",
      theme: "climatologia",
      excerpt:
        "compreensao das massas de ar que atuam no brasil e seus impactos sobre temperatura e chuvas.",
      content: [
        {
          heading: "conteudo trabalhado",
          paragraphs: [
            "a postagem aborda as massas equatoriais, tropicais e polar atlantica com exemplos de situacoes reais de previsao do tempo.",
            "o estudo inclui leitura de mapas meteorologicos simplificados e observacao de noticias de clima extremo."
          ]
        },
        {
          heading: "habilidades",
          list: [
            "relacionar massas de ar com variacao de temperatura.",
            "interpretar efeitos de frentes frias em diferentes regioes.",
            "comparar periodo seco e chuvoso em dois estados brasileiros."
          ]
        }
      ]
    },
    {
      id: "7ef-populacao-migracoes",
      title: "populacao brasileira e fluxos migratorios",
      date: "2026-01-30",
      yearId: "7ef",
      theme: "populacao",
      excerpt:
        "analise das migracoes internas no brasil e suas relacoes com trabalho, renda e urbanizacao.",
      content: [
        {
          heading: "resumo",
          paragraphs: [
            "os alunos investigam os principais fluxos migratorios entre regioes brasileiras ao longo do seculo xx e inicio do seculo xxi.",
            "o debate conecta migracao com oportunidades economicas, acesso a servicos e mudancas no espaco urbano." 
          ]
        },
        {
          heading: "roteiro de estudo",
          list: [
            "mapear origem e destino de dois fluxos migratorios historicos.",
            "discutir fatores de expulsao e atracao em grupos.",
            "relacionar migracao e crescimento de periferias urbanas."
          ]
        }
      ]
    },
    {
      id: "8ef-urbanizacao-brasil",
      title: "urbanizacao brasileira e metropolizacao",
      date: "2026-02-24",
      yearId: "8ef",
      theme: "urbanizacao",
      excerpt:
        "estudo sobre crescimento das cidades, rede urbana e desafios de mobilidade e moradia.",
      content: [
        {
          heading: "objetivo",
          paragraphs: [
            "compreender como o processo de industrializacao acelerou a urbanizacao no brasil e consolidou metropoles.",
            "analisar desigualdades socioespaciais em areas centrais e perifericas."
          ]
        },
        {
          heading: "debate guiado",
          list: [
            "o que caracteriza uma metropole?",
            "como a segregacao socioespacial aparece no cotidiano das cidades?",
            "quais politicas publicas podem reduzir desigualdades urbanas?"
          ]
        }
      ]
    },
    {
      id: "8ef-industrializacao-brasil",
      title: "industrializacao do brasil: etapas e impactos",
      date: "2026-02-05",
      yearId: "8ef",
      theme: "industrializacao",
      excerpt:
        "linha do tempo da industrializacao brasileira e dos efeitos territoriais sobre trabalho e infraestrutura.",
      content: [
        {
          heading: "conteudo",
          paragraphs: [
            "a aula compara a industrializacao concentrada no sudeste com processos de desconcentracao industrial mais recentes.",
            "os estudantes observam como rodovias, portos e energia influenciam localizacao industrial."
          ]
        },
        {
          heading: "atividade",
          list: [
            "organizar linha do tempo com tres momentos da industrializacao.",
            "identificar duas regioes com crescimento industrial recente.",
            "discutir efeitos ambientais da producao industrial."
          ]
        }
      ]
    },
    {
      id: "9ef-globalizacao-redes",
      title: "globalizacao e redes de circulacao",
      date: "2026-02-27",
      yearId: "9ef",
      theme: "globalizacao",
      excerpt:
        "como fluxos de informacao, mercadorias e capitais conectam territorios em diferentes escalas.",
      content: [
        {
          heading: "panorama",
          paragraphs: [
            "a postagem apresenta a globalizacao como processo desigual, com ganhos e perdas distribuidos de forma diferente entre paises e regioes.",
            "o estudo usa exemplos de cadeias produtivas e plataformas digitais para discutir interdependencia." 
          ]
        },
        {
          heading: "pontos de analise",
          list: [
            "diferenca entre fluxo material e fluxo imaterial.",
            "papel da logistica na integracao dos mercados.",
            "efeitos da globalizacao no mercado de trabalho local."
          ]
        }
      ]
    },
    {
      id: "9ef-meio-ambiente-riscos",
      title: "meio ambiente e riscos socioambientais",
      date: "2026-03-03",
      yearId: "9ef",
      theme: "meio ambiente",
      excerpt:
        "estudo de desastres naturais e vulnerabilidade social em areas urbanas e rurais.",
      content: [
        {
          heading: "contexto",
          paragraphs: [
            "os alunos analisam eventos de enchente, deslizamento e seca, relacionando fatores naturais com ocupacao inadequada do solo.",
            "o foco e desenvolver leitura critica sobre prevencao, planejamento urbano e defesa civil."
          ]
        },
        {
          heading: "proposta de intervencao",
          list: [
            "mapear area de risco no entorno da escola.",
            "registrar medidas preventivas para periodo chuvoso.",
            "elaborar cartaz informativo de seguranca comunitaria."
          ]
        }
      ]
    },
    {
      id: "1em-geopolitica-fronteiras",
      title: "geopolitica: fronteiras e conflitos atuais",
      date: "2026-02-16",
      yearId: "1em",
      theme: "geopolitica",
      excerpt:
        "introducao a conceitos geopoliticos com leitura de casos contemporaneos de disputas territoriais.",
      content: [
        {
          heading: "conceitos-chave",
          paragraphs: [
            "territorio, soberania, estado e fronteira sao abordados com exemplos do noticiario internacional.",
            "a aula destaca que fronteiras podem ser politicas, economicas e culturais." 
          ]
        },
        {
          heading: "atividade de analise",
          list: [
            "selecionar uma noticia internacional e identificar o interesse geopolitico central.",
            "comparar dois atores envolvidos no conflito e seus objetivos.",
            "registrar possiveis impactos humanitarios."
          ]
        }
      ]
    },
    {
      id: "1em-cartografia-geotecnologias",
      title: "geotecnologias no estudo do territorio",
      date: "2026-01-28",
      yearId: "1em",
      theme: "cartografia",
      excerpt:
        "introducao a sensoriamento remoto, gps e sistemas de informacao geografica para leitura espacial.",
      content: [
        {
          heading: "aplicacoes",
          paragraphs: [
            "a postagem mostra como imagens de satelite ajudam no monitoramento de desmatamento, queimadas e expansao urbana.",
            "os estudantes entram em contato com linguagem cartografica digital e analise por camadas."
          ]
        },
        {
          heading: "experiencia pratica",
          list: [
            "comparar duas imagens de satelite da mesma area em anos diferentes.",
            "identificar uma mudanca de uso do solo.",
            "relacionar a mudanca observada com atividade economica local."
          ]
        }
      ]
    },
    {
      id: "2em-agropecuaria-espaco",
      title: "agropecuaria brasileira e organizacao do espaco",
      date: "2026-02-22",
      yearId: "2em",
      theme: "agropecuaria",
      excerpt:
        "discussao sobre agronegocio, agricultura familiar e conflitos no uso da terra.",
      content: [
        {
          heading: "abordagem",
          paragraphs: [
            "a aula diferencia modelos produtivos e discute papel da tecnologia no aumento da produtividade.",
            "tambem analisa efeitos sociais da concentracao fundiaria e da modernizacao no campo." 
          ]
        },
        {
          heading: "eixos de discussao",
          list: [
            "qual a diferenca entre agricultura empresarial e familiar?",
            "como a mecanizacao altera a dinamica do trabalho rural?",
            "quais impactos ambientais surgem da expansao de monoculturas?"
          ]
        }
      ]
    },
    {
      id: "2em-geopolitica-energia",
      title: "energia, recursos estrategicos e geopolitica",
      date: "2026-03-02",
      yearId: "2em",
      theme: "geopolitica",
      excerpt:
        "relacao entre matriz energetica, dependencia externa e disputas por recursos naturais.",
      content: [
        {
          heading: "resumo da postagem",
          paragraphs: [
            "os estudantes avaliam como petroleo, gas e minerais criticos influenciam aliancas e tensoes internacionais.",
            "o texto propoe comparar fontes renovaveis e nao renovaveis em termos economicos e geoestrategicos." 
          ]
        },
        {
          heading: "roteiro para seminario",
          list: [
            "escolher um recurso energetico e mapear produtores globais.",
            "identificar dependencia energetica de um pais importador.",
            "avaliar como transicao energetica pode alterar relacoes internacionais."
          ]
        }
      ]
    },
    {
      id: "3em-populacao-demografia",
      title: "demografia e transformacoes da populacao brasileira",
      date: "2026-02-11",
      yearId: "3em",
      theme: "populacao",
      excerpt:
        "analise de transicao demografica, envelhecimento populacional e politicas publicas.",
      content: [
        {
          heading: "foco",
          paragraphs: [
            "a postagem trabalha taxas de natalidade, mortalidade e expectativa de vida para explicar mudancas na estrutura etaria do brasil.",
            "o tema conecta dinamica populacional com mercado de trabalho, previdencia e planejamento urbano." 
          ]
        },
        {
          heading: "atividade",
          list: [
            "interpretar dois graficos demograficos de periodos diferentes.",
            "explicar o que e bonus demografico.",
            "propor uma politica publica para envelhecimento populacional."
          ]
        }
      ]
    },
    {
      id: "3em-meio-ambiente-enem",
      title: "questoes ambientais e repertorio para enem",
      date: "2026-03-04",
      yearId: "3em",
      theme: "meio ambiente",
      excerpt:
        "revisao de temas ambientais recorrentes em vestibulares com foco em interpretacao e argumentacao.",
      content: [
        {
          heading: "estrutura de revisao",
          paragraphs: [
            "o material organiza conceitos de mudancas climaticas, desmatamento, recursos hidricos e justica ambiental.",
            "cada bloco inclui questoes comentadas e estrategia de leitura de enunciado." 
          ]
        },
        {
          heading: "estrategia para prova",
          list: [
            "identificar palavra-chave no comando da questao.",
            "relacionar fenomeno ambiental a escala geografica correta.",
            "usar repertorio atual sem perder o foco conceitual."
          ]
        }
      ]
    }
  ];

  const yearLabelById = YEARS.reduce((acc, year) => {
    acc[year.id] = year.label;
    return acc;
  }, {});

  const themes = Array.from(new Set(POSTS.map((post) => post.theme))).sort((a, b) =>
    a.localeCompare(b, "pt-BR")
  );

  const posts = POSTS.map((post) => ({
    ...post,
    yearLabel: yearLabelById[post.yearId] || post.yearId
  })).sort((a, b) => b.date.localeCompare(a.date));

  window.GEO_BLOG_DATA = {
    years: YEARS,
    themes,
    posts
  };
})();
