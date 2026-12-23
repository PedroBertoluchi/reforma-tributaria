import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { casosAlterados } from "../casos/casos-alterados.mjs";
import { linhasAlteradas, primeiroId } from "../casos/linhas-alteradas.mjs";
import { gravarJson, raiz } from "../arquivos.mjs";
import { tabelasDoNucleo } from "../esquema.mjs";
import { extrair } from "../exportar-dados.mjs";
import { pastaSaida, trabalho } from "../motor-oficial.mjs";
import { derrubarAlterado, enderecosAlterados, subirAlterado } from "../oraculo.mjs";
import { gravarArquivoDeCasos } from "./arquivo-de-casos.mjs";
import { resolverCasos } from "./perguntar.mjs";
import { contarPorStatus } from "./resumir.mjs";

function copiarBanco() {
  const pasta = join(trabalho, "alterada");
  const copia = join(pasta, "calculadora-pro.db");
  mkdirSync(pasta, { recursive: true });
  copyFileSync(join(pastaSaida, "calculadora-pro.db"), copia);
  return copia;
}

function acrescentar(banco, { origem, colunas }, novas) {
  const colunaDe = (campo) => colunas[campo]?.nome ?? campo;
  for (const nova of novas) {
    const campos = Object.keys(nova);
    const marcadores = campos.map(() => "?").join(", ");
    banco
      .prepare(`INSERT INTO ${origem} (${campos.map(colunaDe).join(", ")}) VALUES (${marcadores})`)
      .run(...campos.map((campo) => nova[campo]));
  }
  return extrair(banco, `(SELECT * FROM ${origem} WHERE ${colunaDe("id")} >= ${primeiroId})`, colunas);
}

function alterarBanco(caminho, linhas) {
  const banco = new DatabaseSync(caminho);
  const tabelas = Object.fromEntries(
    Object.entries(linhas).map(([chave, novas]) => [chave, acrescentar(banco, tabelasDoNucleo[chave], novas)]),
  );
  banco.close();
  return tabelas;
}

async function perguntarAoAlterado(banco) {
  await subirAlterado(banco);
  try {
    return await resolverCasos(casosAlterados(), enderecosAlterados);
  } finally {
    await derrubarAlterado();
  }
}

export async function gerarBaseAlterada(contexto) {
  const banco = copiarBanco();
  const linhas = alterarBanco(banco, linhasAlteradas(contexto));
  const resultados = await perguntarAoAlterado(banco);
  const destino = join(raiz, "vetores", "base-alterada");
  gravarJson(join(destino, "linhas.json"), linhas);
  gravarArquivoDeCasos(join(destino, "casos.json"), resultados, ({ caminho }) => ({ rota: caminho }));
  return {
    casos: resultados.length,
    porStatus: contarPorStatus(resultados),
    linhas: Object.fromEntries(Object.entries(linhas).map(([chave, tabela]) => [chave, tabela.linhas.length])),
  };
}
