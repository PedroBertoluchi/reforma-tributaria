#!/usr/bin/env bash
set -euo pipefail
pasta=${1:?informe a pasta dos pacotes}
linha="Copyright (c) 2026 Receita Federal do Brasil"
total=0

recusar() {
  echo "$1" >&2
  exit 1
}

for pacote in "$pasta"/*; do
  case "$pacote" in
    *.tgz | *.crate)
      nomes=$(tar -tzf - < "$pacote")
      nivel='[^/]+/'
      extrair() { tar -xzOf - "$1" < "$pacote"; }
      ;;
    *.nupkg)
      nomes=$(unzip -Z1 "$pacote")
      nivel=''
      extrair() { unzip -p "$pacote" "$1"; }
      ;;
    *) continue ;;
  esac
  licenca=$(grep -m 1 -xE "${nivel}LICENSE" <<< "$nomes") || recusar "$pacote sem o arquivo LICENSE"
  avisos=$(grep -m 1 -xE "${nivel}AVISOS\.md" <<< "$nomes") || recusar "$pacote sem o arquivo AVISOS.md"
  texto=$(extrair "$avisos" | tr -d '\r')
  grep -qxF "$linha" <<< "$texto" || recusar "$pacote sem o aviso de licença da Receita no AVISOS.md"
  grep -q "Permission is hereby granted" <<< "$texto" || recusar "$pacote sem o texto da licença no AVISOS.md"
  total=$((total + 1))
done
test "$total" -gt 0
echo "$total pacote(s) com a licença da Receita"
