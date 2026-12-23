#!/bin/sh
set -eu
geral=/obra/calculadora-rtc-regime-regular
simples=/obra/calculadora-rtc-simples-nacional
insistir() {
  vez=1
  until "$@"; do
    if [ "$vez" -ge 5 ]; then
      echo "falhou $vez vezes: $*" >&2
      return 1
    fi
    echo "tentativa $vez falhou: $*" >&2
    sleep $((vez * ${RTC_PAUSA:-15}))
    vez=$((vez + 1))
  done
}
testar() {
  rm -f "/tmp/captura-$nome.txt"
  RTC_CAPTURA="/tmp/captura-$nome.txt" ./mvnw -B test -Dmaven.test.failure.ignore=true > "/tmp/testes-$nome.log" 2>&1 && return 0
  tail -n 20 "/tmp/testes-$nome.log" >&2
  return 1
}
mkdir -p /obra /saida
cp -r /fonte/. /obra/
mkdir -p "$geral/calculadora/db" "$simples/calculadora/db"
cd "$geral"
insistir ./mvnw -B -q flyway:migrate -Dflyway.configFiles=./flyway/flyway-pro.conf
cp calculadora/db/calculadora-pro.db /saida/calculadora-pro.db
cp calculadora/db/calculadora-pro.db "$simples/calculadora/db/"
cp -r flyway "$simples/"
for projeto in "$geral" "$simples"; do
  cd "$projeto"
  nome=$(basename "$projeto")
  mkdir -p src/main/java/br/gov/serpro/rtc/captura
  cp /opt/oraculo/Captura.java src/main/java/br/gov/serpro/rtc/captura/
  if [ "${RTC_TESTES:-1}" = "1" ]; then
    insistir testar
    cp "/tmp/testes-$nome.log" /saida/
    cp "/tmp/captura-$nome.txt" /saida/ 2>/dev/null || true
    grep -E "Tests run: [0-9]+, Failures: [0-9]+, Errors: [0-9]+, Skipped: [0-9]+$|BUILD " "/tmp/testes-$nome.log" | tail -n 2
  fi
  insistir ./mvnw -B -q package -DskipTests
done
cd "$geral"
java -Xmx1g -Duser.language=pt -Duser.country=BR -Dspring.profiles.active=offline -jar target/api-regime-geral.jar --logging.level.root=ERROR --logging.level.br.gov.serpro=OFF &
cd "$simples"
java -Xmx768m -Duser.language=pt -Duser.country=BR -Dspring.profiles.active=offline -jar target/api-simples-nacional.jar --logging.level.root=ERROR --logging.level.br.gov.serpro=OFF &
echo ORACULO-PRONTO-PARA-SUBIR
wait
