#!/usr/bin/env bash
# auto-apresentacoes.sh — verifica pedidos pendentes no supabase e gera apresentações via claude
# executar via cron a cada N minutos ou manualmente

set -euo pipefail

# --- configuração -----------------------------------------------------------
PROJECT_DIR="."
OUTPUT_BASE="$PROJECT_DIR/apresentações"

SUPABASE_URL="https://YOUR_SUPABASE_URL.supabase.co"
SUPABASE_KEY="YOUR_SUPABASE_KEY"

# claude cli — caminho do binário dentro da extensão vscode
CLAUDE_BIN="/home/gabriel/.var/app/com.visualstudio.code/data/vscode/extensions/anthropic.claude-code-2.1.86-linux-x64/resources/native-binary/claude"

LOCKFILE="/tmp/auto-apresentacoes.lock"
LOGFILE="$PROJECT_DIR/auto-apresentacoes.log"

# --- funções auxiliares ------------------------------------------------------
log() { printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOGFILE"; }

supabase_get() {
  curl -sf "${SUPABASE_URL}/rest/v1/$1" \
    -H "apikey: ${SUPABASE_KEY}" \
    -H "Authorization: Bearer ${SUPABASE_KEY}"
}

supabase_patch() {
  local path="$1" body="$2"
  curl -sf "${SUPABASE_URL}/rest/v1/${path}" \
    -X PATCH \
    -H "apikey: ${SUPABASE_KEY}" \
    -H "Authorization: Bearer ${SUPABASE_KEY}" \
    -H "Content-Type: application/json" \
    -H "Prefer: return=representation" \
    -d "$body"
}

# --- lock para evitar execuções paralelas ------------------------------------
if [ -e "$LOCKFILE" ]; then
  pid=$(cat "$LOCKFILE" 2>/dev/null || true)
  if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
    log "outra instância já está rodando (pid $pid). saindo."
    exit 0
  fi
  rm -f "$LOCKFILE"
fi
echo $$ > "$LOCKFILE"
trap 'rm -f "$LOCKFILE"' EXIT

# --- buscar pedidos pendentes ------------------------------------------------
log "verificando pedidos pendentes..."

pending=$(supabase_get "presentation_requests?select=id,output_slug,prompt_codex&status=eq.pendente&order=id.asc" || echo "[]")
count=$(echo "$pending" | jq 'length')

if [ "$count" -eq 0 ] || [ "$count" = "null" ]; then
  log "nenhum pedido pendente."
  exit 0
fi

log "$count pedido(s) pendente(s) encontrado(s)."

# --- processar cada pedido ---------------------------------------------------
echo "$pending" | jq -c '.[]' | while IFS= read -r row; do
  id=$(echo "$row" | jq -r '.id')
  slug=$(echo "$row" | jq -r '.output_slug')
  prompt=$(echo "$row" | jq -r '.prompt_codex')

  log "processando pedido #$id (slug: $slug)..."

  # marcar como em_processamento
  supabase_patch \
    "presentation_requests?id=eq.${id}" \
    '{"status":"em_processamento"}' > /dev/null 2>&1 || true

  # adaptar o caminho de saída: apresentacoes/ → apresentações/
  prompt_adapted=$(echo "$prompt" | sed "s|apresentacoes/${slug}/|apresentações/${slug}/|g")

  # criar diretório de saída
  mkdir -p "${OUTPUT_BASE}/${slug}"

  # rodar claude com o prompt
  if "$CLAUDE_BIN" -p "$prompt_adapted" \
    --allowedTools "Bash,Read,Write,Edit,Glob,Grep" \
    --cwd "$PROJECT_DIR" \
    >> "$LOGFILE" 2>&1; then

    # verificar se o arquivo foi criado
    if [ -f "${OUTPUT_BASE}/${slug}/index.html" ]; then
      supabase_patch \
        "presentation_requests?id=eq.${id}" \
        '{"status":"concluido"}' > /dev/null 2>&1 || true
      log "pedido #$id concluido com sucesso."
    else
      supabase_patch \
        "presentation_requests?id=eq.${id}" \
        '{"status":"erro"}' > /dev/null 2>&1 || true
      log "pedido #$id: claude rodou mas o arquivo não foi criado."
    fi
  else
    supabase_patch \
      "presentation_requests?id=eq.${id}" \
      '{"status":"erro"}' > /dev/null 2>&1 || true
    log "pedido #$id: erro ao rodar claude."
  fi
done

log "processamento finalizado."
