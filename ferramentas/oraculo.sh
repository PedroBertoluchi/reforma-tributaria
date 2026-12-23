#!/usr/bin/env bash
set -euo pipefail

geral=/obra/calculadora-rtc-regime-regular
simples=/obra/calculadora-rtc-simples-nacional

com_tentativas() {
  local tentativa=1
  until "$@"; do
    if [ "$tentativa" -ge 5 ]; then
      echo "falhou $tentativa vezes: $*" >&2
      return 1
    fi
    echo "tentativa $tentativa falhou: $*" >&2
    sleep $((tentativa * 15))
    tentativa=$((tentativa + 1))
  done
}

testar() {
  local nome=$1
  rm -f "/tmp/captura-$nome.txt"
  RTC_CAPTURA="/tmp/captura-$nome.txt" mvn -B test -Dmaven.test.failure.ignore=true > "/tmp/testes-$nome.log" 2>&1 \
    && return 0
  tail -n 20 "/tmp/testes-$nome.log" >&2
  return 1
}

guardar_testes() {
  local nome=$1
  local resumo="Tests run: [0-9]+, Failures: [0-9]+, Errors: [0-9]+, Skipped: [0-9]+$|BUILD "
  cp "/tmp/testes-$nome.log" /saida/
  cp "/tmp/captura-$nome.txt" /saida/
  { grep -E "$resumo" "/tmp/testes-$nome.log" || true; } | tail -n 2
}

gerar_base() {
  cd "$geral"
  com_tentativas mvn -B -q flyway:migrate -Dflyway.configFiles=./flyway/flyway-pro.conf
  cp calculadora/db/calculadora-pro.db /saida/calculadora-pro.db
  cp calculadora/db/calculadora-pro.db "$simples/calculadora/db/"
  cp -r flyway "$simples/"
}

compilar_com_captura() {
  local projeto=$1 nome
  nome=$(basename "$projeto")
  cd "$projeto"
  mkdir -p src/main/java/br/gov/serpro/rtc/captura
  cp /opt/oraculo/Captura.java src/main/java/br/gov/serpro/rtc/captura/
  com_tentativas testar "$nome"
  guardar_testes "$nome"
  com_tentativas mvn -B -q package -DskipTests
}

iniciar_motor() {
  local projeto=$1 memoria=$2 jar=$3
  cd "$projeto"
  java "-Xmx$memoria" -Duser.language=pt -Duser.country=BR -Dspring.profiles.active=offline -jar "target/$jar" \
    --logging.level.root=ERROR --logging.level.br.gov.serpro=OFF &
}

mkdir -p /obra /saida
cp -r /fonte/. /obra/
mkdir -p "$geral/calculadora/db" "$simples/calculadora/db"
gerar_base
compilar_com_captura "$geral"
compilar_com_captura "$simples"
iniciar_motor "$geral" 1g api-regime-geral.jar
iniciar_motor "$simples" 768m api-simples-nacional.jar
wait
