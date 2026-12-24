#!/usr/bin/env bash
set -euo pipefail

: "${1:?informe os SDKs, por exemplo: 10 11}"
raiz=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
pacote=Bertoluchi.ReformaTributaria.Blazor
arquivos=(calculadora-reforma-tributaria.js componente/index.js "$pacote.lib.module.js")
versao=$(node "$raiz/ferramentas/versao.mjs")
trabalho=$(mktemp -d)
servidor=

encerrar_servidor() {
  [ -z "$servidor" ] && return
  kill "$servidor" 2> /dev/null || true
  wait "$servidor" 2> /dev/null || true
  servidor=
}

trap 'encerrar_servidor; rm -rf "$trabalho"' EXIT

criar_aplicacao() {
  local sdk=$1
  printf '{ "sdk": { "version": "%s.0.100", "rollForward": "latestFeature" } }\n' "$sdk" > global.json
  cat > nuget.config << 'FIM'
<configuration>
  <packageSources>
    <add key="local" value="../pacotes" />
  </packageSources>
</configuration>
FIM
  dotnet new blazor --name Aplicacao --output .
  dotnet add package "$pacote" --version "$versao"
  dotnet publish --output publicado
}

conferir_arquivos() {
  local endereco=$1 arquivo
  for arquivo in "${arquivos[@]}"; do
    curl --fail --silent --show-error --retry 20 --retry-delay 1 --retry-connrefused \
      --output /dev/null "$endereco/_content/$pacote/$arquivo"
  done
}

dotnet pack "$raiz/pacotes/dotnet/src/$pacote" --configuration Release --output "$trabalho/pacotes"
export NUGET_PACKAGES="$trabalho/cache"

for sdk in "$@"; do
  mkdir "$trabalho/$sdk"
  cd "$trabalho/$sdk"
  criar_aplicacao "$sdk"
  cd publicado
  endereco="http://127.0.0.1:$((5000 + sdk))"
  dotnet Aplicacao.dll --urls "$endereco" &
  servidor=$!
  conferir_arquivos "$endereco"
  encerrar_servidor
  echo "SDK $sdk: o componente Blazor instalado entrega os ${#arquivos[@]} arquivos da tela"
done
