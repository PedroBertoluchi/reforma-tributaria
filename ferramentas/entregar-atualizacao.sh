#!/usr/bin/env bash
set -euo pipefail

if [ -z "$(git status --porcelain -- dados vetores)" ]; then
  echo "Nada mudou nos dados"
  exit 0
fi

versao=$(node ferramentas/versao.mjs subir)
node ferramentas/distribuir-dados.mjs
oficial=$(node -p "JSON.parse(require('node:fs').readFileSync('dados/versao.json','utf8')).motor")
ramo="atualizacao/${versao}-${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:-1}"

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git switch -c "$ramo"
git add -A
git commit -m "Dados da versão oficial ${oficial}" -m "Tabelas e vetores gerados pelo motor da Receita, sem edição manual."
trap 'git push --quiet origin --delete "$ramo" || true' EXIT
git push origin "$ramo"

commit=$(git rev-parse HEAD)

disparar_e_esperar() {
  local arquivo=$1 ref=$2 execucao=""
  gh workflow run "$arquivo" --ref "$ref"
  for _ in $(seq 1 30); do
    sleep 5
    execucao=$(gh run list --workflow "$arquivo" --event workflow_dispatch --commit "$commit" --json databaseId --jq '.[0].databaseId // empty')
    [ -n "$execucao" ] && break
  done
  [ -n "$execucao" ] || { echo "$arquivo não começou" >&2; return 1; }
  gh run watch "$execucao" --exit-status --interval 20 > /dev/null || { echo "$arquivo falhou na execução $execucao" >&2; return 1; }
  conferida=$execucao
}

disparar_e_esperar ci.yml "$ramo"
gh api "repos/$GITHUB_REPOSITORY/statuses/$commit" -f state=success -f context=ci-ok -f description="Conferência completa neste commit" -f target_url="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$conferida" > /dev/null
git push origin "HEAD:main"
disparar_e_esperar publicar.yml main
disparar_e_esperar paginas.yml main
