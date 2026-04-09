# Dashboard Visual Guidelines

Este documento compila as diretrizes visuais do dashboard baseadas nas variáveis de tokens (`tokens.css`) e nos estilos da interface (`base.css`). Utilize estas regras como consulta para aplicar o mesmo design system em outros projetos.

## 1. Tipografia (Typography)
O projeto utiliza a fonte **Manrope** com fallbacks padrão do sistema.
- **Font-family Principal:** `"Manrope", "Segoe UI", sans-serif`
- **Import:** `https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap`
- **Tamanhos e Pesos:**
  - **Body (Corpo):** 14px (peso regular, line-height 1.45)
  - **Título Principal (H1):** `clamp(0px, 2.8vw, 36px)` (desktop) | `clamp(22px, 6.4vw, 30px)` (mobile). Peso: 800 (Extra-bold), letter-spacing: -0.02em, line-height: 1.
  - **Título de Seção (H2):** 18px (desktop) | 16px (mobile). Peso: 800, letter-spacing: -0.01em.
  - **Título de Gráfico/Cards (H3):** 15px (desktop) | 14px (mobile). Peso: 700 (Bold).
  - **Valores de Métricas (Hero Numbers):** `clamp(34px, 4vw, 52px)` (line-height 1, letter-spacing: -0.02em).
  - **Textos Secundários / Muted (p):** 13px na seção e 12px nos subtítulos de gráficos. (No mobile: 12px e 11px).
  - **Tags / Legendas (Chips):** 11.5px (desktop) | 11px (mobile). Altura: 28px (desktop) / 26px (mobile).

## 2. Paleta de Cores (Themes e Tokens)

### Modo Claro (Light Theme)
- **Backgrounds:**
  - `--bg`: `#f5f6f7` (fundo geral e dos chips de legenda)
  - `--surface`: `#ffffff` (fundos puros, ex: área interna de gráficos)
  - `--surface2`: `#f0f2f4`
  - `--panel-bg`: `#f5f6f7`
  - `--panel-bg-strong`: `#eef0f2`
- **Bordas (Borders):**
  - `--border`: `#d7dbe0` (divisões internas, selects, chips)
  - `--panel-border`: `#d7dbe0` (contornos externos de caixas)
- **Texto:**
  - `--text`: `#2b323b`
  - `--text-muted`: `#6f7883`
- **Accents:**
  - `--accent`: `#5c6b7a` (cor de mixagem para `:hover`, `focus` e gradientes)
  - `--success`: `#5c6b7a`

### Modo Escuro (Dark Theme)
- **Backgrounds:**
  - `--bg`: `#121212`
  - `--surface`: `#1e1e1e`
  - `--surface2`: `#252525`
  - `--panel-bg`: `#171717`
  - `--panel-bg-strong`: `#1d1d1d`
- **Bordas:**
  - `--border`: `#3a3a3a`
  - `--panel-border`: `#343434`
- **Texto:**
  - `--text`: `#f1f1f1`
  - `--text-muted`: `#b0b0b0`
- **Accents:**
  - `--accent`: `#a0a0a0`
  - `--success`: `#9a9a9a`

## 3. Sombras e Bordas (Border Radius)
- **Painéis / Seções Gerais:**
  - **Border-radius:** `10px` (`var(--radius)`)
  - **Sombra:** desativada (`box-shadow: none`) — layout flat com contornos `1px solid var(--panel-border)`.
- **Componentes Compactos (Selects, Botões, Panel-compact):**
  - **Border-radius:** `8px` (`var(--radius-sm)`)
- **Tags e Legend Chips:**
  - **Border-radius:** `7px`

## 4. Estrutura e Grid (Layout)
- **Shell (Área Útil):** `max-width: 1320px`, centralizado.
- **Padding da Tela:** `24px 20px` (desktop) | `8px` (mobile).
- **Espaçamento entre Content Sections:** `gap: 32px`
- **Padding interno das Content Sections:** `24px`. Grid interno: `repeat(3, 1fr)` com `gap: 14px`.
- **Painéis de Gráficos (`.panel`):** `align-content: start`, `gap: 11px`, padding `14px` (ou `12px` no `.compact`).

## 5. Decoração de Fundo (Gradientes)

O projeto utiliza gradientes radiais sutis no **topo** e no **rodapé** da página como elemento decorativo. Eles são aplicados via pseudo-elementos `::before` e `::after` no container raiz da aplicação.

### Gradiente Superior (`::before`)
Posicionado no topo absoluto da página, esfacelando de cima para baixo.

```css
.app::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 72px;
  background:
    radial-gradient(circle at 15% 0%, color-mix(in srgb, #d48ce1 35%, transparent) 0%, transparent 60%),
    radial-gradient(ellipse at 50% -10%, color-mix(in srgb, #78aeda 35%, transparent) 0%, transparent 50%),
    radial-gradient(circle at 85% 0%, color-mix(in srgb, #e68daa 35%, transparent) 0%, transparent 35%);
  mask-image: linear-gradient(to bottom, black 0%, transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, black 0%, transparent 100%);
  pointer-events: none;
  z-index: -1;
}
```

### Gradiente Inferior (`::after`)
Posicionado no rodapé da página, esfacelando de baixo para cima.

```css
.app::after {
  content: "";
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  height: 72px;
  background:
    radial-gradient(circle at 15% 100%, color-mix(in srgb, #d48ce1 35%, transparent) 0%, transparent 60%),
    radial-gradient(ellipse at 50% 110%, color-mix(in srgb, #78aeda 35%, transparent) 0%, transparent 50%),
    radial-gradient(circle at 85% 100%, color-mix(in srgb, #e68daa 35%, transparent) 0%, transparent 35%);
  mask-image: linear-gradient(to top, black 0%, transparent 100%);
  -webkit-mask-image: linear-gradient(to top, black 0%, transparent 100%);
  pointer-events: none;
  z-index: -1;
  transform: translateY(-100%);
}
```

**Cores utilizadas nos gradientes:**
- Roxo suave: `#d48ce1`
- Azul pastel: `#78aeda`
- Rosa suave: `#e68daa`

> [!NOTE]
> Os gradientes ficam sempre atrás do conteúdo (`z-index: -1`). O container raiz deve ter `position: relative` para servir de âncora. O conteúdo interno deve ter `position: relative; z-index: 1` para sobrepor o gradiente.

## 6. UI Elements & Form Controls

### Botões Secundários (`.btnSecondary`) e Selects
- **Forma:** Altura de `36px`, arredondamento de `8px`, contorno e fundo via `var(--border)`.
- **Hover:** `color-mix(in srgb, var(--accent) 7%, var(--surface2))` no fundo e `38%` na borda.
- **Focus Ring:** contorno de 3px `color-mix(in srgb, var(--accent) 26%, transparent)` com offset de `1px`.

### Legend Chips (`.legendChip`)
- **Padrão:** Altura `28px`, fundo `var(--bg)`, contorno `var(--border)`, fonte `11.5px` em `var(--text-muted)`.
- **Ativo:** Borda `56% var(--accent)`, fundo `12% var(--accent)`, texto `var(--text)`.

### Barras de Progresso
- **Track:** `height: 10px`, `border-radius: 999px`, fundo `var(--surface2)`.
- **Fill:** `linear-gradient(90deg, var(--accent), var(--success))`.

---

## 7. Responsividade (Breakpoints)
- `1320px`: grade de 3 → 2 colunas
- `980px`: header empilha, grade → 1 coluna
- `680px`: paddings compactados

## 8. Checklist de Reuso
1. Copiar `tokens.css` e `base.css`.
2. Garantir import da Manrope.
3. Adicionar gradientes decorativos via `::before` / `::after` no container raiz.
4. Usar `color-mix()` nativo para hover/active em vez de rgba hardcoded.
5. Validar dark/light removendo hardcodes (`#fff`, `#000`) de áreas estruturais.
6. Testar responsividade em `1320px`, `980px` e `680px`.

> [!NOTE]
> **Dica Arquitetural:** Este sistema é fortemente focado em **grid modular** e **`color-mix()` nativo do CSS**. Utilize `color-mix(in srgb, corX proporção%, corY)` como alternativa ao rgba manual para todos os estados de interação, herdando a flexibilidade diretamente das variáveis raiz (tokens).
