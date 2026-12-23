#!/usr/bin/env bash
set -euo pipefail

pasta=${1:?informe a pasta dos pacotes}
linha_da_receita="Copyright (c) 2026 Receita Federal do Brasil"
total=0

recusar() {
  echo "$1" >&2
  exit 1
}

listar_pacote() {
  case "$1" in
    *.nupkg) unzip -Z1 "$1" ;;
    *) tar -tzf - < "$1" ;;
  esac
}

extrair_do_pacote() {
  local pacote=$1 entrada=$2
  case "$pacote" in
    *.nupkg) unzip -p "$pacote" "$entrada" ;;
    *) tar -xzOf - "$entrada" < "$pacote" ;;
  esac
}

conferir_pacote() {
  local pacote=$1 nivel nomes avisos texto
  case "$pacote" in
    *.nupkg) nivel='' ;;
    *) nivel='[^/]+/' ;;
  esac
  nomes=$(listar_pacote "$pacote")
  grep -qxE "${nivel}LICENSE" <<< "$nomes" || recusar "$pacote sem o arquivo LICENSE"
  avisos=$(grep -m 1 -xE "${nivel}AVISOS\.md" <<< "$nomes") || recusar "$pacote sem o arquivo AVISOS.md"
  texto=$(extrair_do_pacote "$pacote" "$avisos" | tr -d '\r')
  grep -qxF "$linha_da_receita" <<< "$texto" || recusar "$pacote sem o aviso de licença da Receita no AVISOS.md"
  grep -q "Permission is hereby granted" <<< "$texto" || recusar "$pacote sem o texto da licença no AVISOS.md"
}

for pacote in "$pasta"/*; do
  case "$pacote" in
    *.tgz | *.crate | *.nupkg)
      conferir_pacote "$pacote"
      total=$((total + 1))
      ;;
  esac
done
test "$total" -gt 0
echo "$total pacote(s) com a licença da Receita"
