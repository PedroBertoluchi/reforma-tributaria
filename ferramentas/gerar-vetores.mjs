import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { raiz } from "./arquivos.mjs";
import { casosBaseDeCalculo } from "./casos/base-calculo.mjs";
import { criarContexto, lerTabelas } from "./casos/contexto.mjs";
import { serializar } from "./casos/numeros.mjs";
import { casosObservabilidade } from "./casos/observabilidade.mjs";
import { casosPedagio } from "./casos/pedagio.mjs";
import { casosGerais } from "./casos/regime-geral.mjs";
import { casosSimplesNacional } from "./casos/simples-nacional.mjs";
import { gravarVersao } from "./exportar-dados.mjs";
import { enderecos } from "./oraculo.mjs";
import { gravarArquivoDeCasos } from "./vetores/arquivo-de-casos.mjs";
import { gerarBaseAlterada } from "./vetores/base-alterada.mjs";
import { casosOficiais } from "./vetores/casos-oficiais.mjs";
import { encerrarConexoes, resolverCasos } from "./vetores/perguntar.mjs";
import { resumir } from "./vetores/resumir.mjs";

const SEMENTE = 20261222;
const pastas = ["regime-geral", "observabilidade", "pedagio", "base-calculo", "simples-nacional"];
const destino = join(raiz, "vetores");

function planejarCasos(contexto, tabelas) {
  const oficiais = casosOficiais();
  const gerados = {
    "regime-geral": casosGerais(contexto),
    observabilidade: { gerados: casosObservabilidade(contexto) },
    pedagio: { gerados: casosPedagio(contexto) },
    "base-calculo": { gerados: casosBaseDeCalculo(contexto) },
    "simples-nacional": { gerados: casosSimplesNacional(contexto, tabelas.simples) },
  };
  return pastas.flatMap((pasta) => [
    ...oficiais.filter((caso) => caso.pasta === pasta).map((caso) => ({ ...caso, arquivo: "oficiais" })),
    ...Object.entries(gerados[pasta]).flatMap(([arquivo, casos]) => casos.map((caso) => ({ ...caso, arquivo }))),
  ]);
}

const DO_GRUPO = ["cbs", "ibsEstadual", "ibsMunicipal"];

function informaSoOSeletivoEm2027(entrada) {
  const corpo = typeof entrada === "string" ? entrada : serializar(entrada);
  if (!/"(dhFatoGerador|dataHoraEmissao)":\s*"2027/.test(corpo)) return false;
  const nominais = [...corpo.matchAll(/"aliquotasNominais":\s*\{([^{}]*(\{[^{}]*\})?[^{}]*)\}/g)];
  return nominais.some(([, grupo]) => grupo.includes('"ad') && !DO_GRUPO.some((campo) => grupo.includes(`"${campo}"`)));
}

const divergeNoSeletivo = (caso) =>
  informaSoOSeletivoEm2027(caso.entrada) &&
  JSON.stringify(caso).match(/REG-036|aliquotas-nominais-informadas-indevidamente/) !== null;

const rotaGravada = ({ pasta, caminho }) => (pasta === "regime-geral" ? {} : { caminho });

function apagarCasosAnteriores() {
  for (const pasta of pastas.map((nome) => join(destino, nome)).filter(existsSync)) {
    for (const arquivo of readdirSync(pasta).filter((nome) => nome.endsWith(".json"))) rmSync(join(pasta, arquivo));
  }
}

function gravarCasos(resultados) {
  apagarCasosAnteriores();
  const porArquivo = Map.groupBy(resultados, ({ pasta, arquivo }) => join(pasta, `${arquivo}.json`));
  let bytes = 0;
  for (const [nome, casos] of porArquivo) {
    const caminho = join(destino, nome);
    gravarArquivoDeCasos(caminho, casos, rotaGravada);
    bytes += statSync(caminho).size;
  }
  return { arquivos: porArquivo.size, bytes };
}

export async function gerarVetores() {
  const tabelas = lerTabelas();
  const contexto = criarContexto(tabelas, SEMENTE);
  const resolvidos = await resolverCasos(planejarCasos(contexto, tabelas), enderecos);
  const resultados = resolvidos.filter((caso) => !divergeNoSeletivo(caso));
  const gravados = gravarCasos(resultados);
  const baseAlterada = await gerarBaseAlterada(contexto);
  gravarVersao();
  encerrarConexoes();
  return { ...resumir(resultados, tabelas.geral), ...gravados, baseAlterada };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(await gerarVetores(), null, 2));
}
