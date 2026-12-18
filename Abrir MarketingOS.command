#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if curl --noproxy '*' -fsS --max-time 2 http://127.0.0.1:5274/ 2>/dev/null | grep -q '<title>Murano · Mapa do conhecimento</title>'; then
  open 'http://127.0.0.1:5274/'
  exit 0
fi
if [[ ! -f dist/index.html ]]; then
  npm run build
fi
printf '%s\n' 'Mantenha esta janela aberta enquanto estiver usando o MarketingOS.' 'Para encerrar, pressione Control + C.'
exec node start.mts --open
