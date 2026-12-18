#!/bin/zsh
set -eu
cd "${0:A:h}/../.."
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if curl --noproxy '*' -fsS --max-time 2 http://127.0.0.1:5294/ 2>/dev/null | grep -q '<title>MarketingOS · Agente de leitura</title>'; then
  open 'http://127.0.0.1:5294/'
  exit 0
fi
printf '%s\n' 'Deixe esta janela aberta durante o teste. Para encerrar, pressione Control + C.'
exec node scripts/ag-ui/lab.mjs --live --open
