import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { gravar, gravarJson, raiz, sha256 } from "./arquivos.mjs";
import { tabelasDoCatalogo, tabelasDoNucleo, tabelasDoSimples } from "./esquema.mjs";
import { arquivos, constantes, enumeracao, excecao, literaisLancados, restricoes } from "./java.mjs";
import { pastaFonte, pastaSaida, repositorios } from "./motor-oficial.mjs";
import { comparar, ordenar } from "./ordem.mjs";
import { executar } from "./processo.mjs";

const geral = repositorios[0].nome;
const simples = repositorios[1].nome;
const caminhoDoBanco = join(pastaSaida, "calculadora-pro.db");

const entradasDaApi = [
  "OperacaoInput",
  "ItemOperacaoInput",
  "ImpostoSeletivoInput",
  "TributacaoRegularInput",
  "CompraGovernamentalInput",
  "AliquotasNominaisInput",
  "AliquotasNominaisImpostoSeletivo",
  "pedagio/PedagioInput",
  "pedagio/TrechoPedagioInput",
  "basecalculo/BaseCalculoUnificadaInput",
  "basecalculo/ComponentesBaseCalculoInput",
  "basecalculo/BaseCalculoUnificadaNfseInput",
  "basecalculo/DocumentoAjusteNfseInput",
  "basecalculo/LocacaoNfseInput",
  "basecalculo/BaseCalculoCibsInput",
  "basecalculo/BaseCalculoISMercadoriasInput",
];

const classesComConstantes = [
  "shared/util/ArredondamentoUtils.java",
  "domain/service/calculotributo/CalculoCbsIbsService.java",
  "domain/service/ProcessamentoItemService.java",
  "domain/service/NomenclaturaService.java",
  "domain/service/basecalculo/BaseCalculoService.java",
  "domain/service/basecalculo/BaseCalculoUnificadaNfseService.java",
  "domain/model/enumeration/SiglasDFeEnum.java",
];

const statusPorExcecao = {
  ValidacaoException: 422,
  CampoInvalidoException: 400,
  EstruturaInconsistenteException: 400,
  EntidadeNaoEncontradaException: 404,
  PlataformaDownloadNaoEncontradaException: 404,
};

const nomeDaClasse = (caminho) => basename(caminho, ".java");

function converter(tipo, valor) {
  if (valor === null || valor === undefined) return null;
  if (tipo === "booleano") return valor === 1 || valor === "S" || valor === "1" || valor === "true";
  if (tipo === "data") return String(valor).slice(0, 10);
  if (tipo === "inteiro") return Number(valor);
  return String(valor);
}

function selecionar({ nome, tipo }, indice) {
  const expressao = tipo === "decimal" ? `CAST(${nome} AS TEXT)` : nome;
  return `${expressao} AS c${indice}`;
}

function compararLinhas(a, b) {
  for (let i = 0; i < a.length; i++) {
    const numeros = typeof a[i] === "number" && typeof b[i] === "number";
    const ordem = numeros ? a[i] - b[i] : comparar(String(a[i]), String(b[i]));
    if (ordem) return ordem;
  }
  return 0;
}

export function extrair(banco, origem, colunas) {
  const campos = Object.keys(colunas);
  const selecao = Object.values(colunas).map(selecionar);
  const linhas = banco
    .prepare(`SELECT ${selecao.join(", ")} FROM ${origem}`)
    .all()
    .map((registro) => campos.map((campo, i) => converter(colunas[campo].tipo, registro[`c${i}`])));
  linhas.sort(compararLinhas);
  return { colunas: campos, linhas };
}

function extrairTabelas(banco, tabelas) {
  return Object.fromEntries(
    Object.entries(tabelas).map(([chave, { origem, colunas }]) => [chave, extrair(banco, origem, colunas)]),
  );
}

function tipoDaColuna({ name, type }) {
  if (/_VIGENCIA$/.test(name)) return "data";
  if (/_(IN|B)_/.test(name)) return "booleano";
  if (/_(VALOR|FATOR|FATOR_RECEITA)$/.test(name)) return "decimal";
  return /INT/i.test(type) ? "inteiro" : "texto";
}

function campoDaColuna(nome, prefixo) {
  return nome
    .replace(`${prefixo}_`, "")
    .toLowerCase()
    .replace(/_(.)/g, (_, letra) => letra.toUpperCase())
    .replace(/^(inicio|fim)Vigencia$/, "$1");
}

function colunasDe(banco, { origem, prefixo }) {
  const declaradas = banco.prepare(`PRAGMA table_info("${origem}")`).all();
  return Object.fromEntries(
    declaradas.map((declarada) => [
      campoDaColuna(declarada.name, prefixo),
      { nome: declarada.name, tipo: tipoDaColuna(declarada) },
    ]),
  );
}

function regrasGerais(enumeracoes) {
  return {
    enumeracoes,
    constantes: Object.fromEntries(
      classesComConstantes.map((caminho) => [nomeDaClasse(caminho), constantes(geral, caminho)]),
    ),
    entradas: Object.fromEntries(
      entradasDaApi.map((entrada) => [basename(entrada), restricoes(geral, `api/model/input/${entrada}.java`)]),
    ),
  };
}

function enumeracoesDe(projeto, pastas) {
  const caminhos = pastas.flatMap((pasta) => (pasta.endsWith(".java") ? [pasta] : arquivos(projeto, pasta)));
  return Object.fromEntries(caminhos.map((caminho) => [nomeDaClasse(caminho), enumeracao(projeto, caminho)]));
}

function literaisDe(projeto, caminhos) {
  return caminhos.flatMap((caminho) =>
    literaisLancados(projeto, caminho).map((literal) => ({ origem: nomeDaClasse(caminho), ...literal })),
  );
}

function statusDe(classe, excecoes) {
  for (let atual = classe; atual; atual = excecoes[atual]?.pai) {
    if (Object.hasOwn(statusPorExcecao, atual)) return statusPorExcecao[atual];
  }
  return 500;
}

function excecoesDeclaradas() {
  const excecoes = Object.fromEntries(
    arquivos(geral, "domain/service/exception").map((caminho) => {
      const { classe, pai, mensagens } = excecao(geral, caminho);
      return [classe, { pai, mensagens }];
    }),
  );
  for (const [classe, declarada] of Object.entries(excecoes)) declarada.status = statusDe(classe, excecoes);
  return excecoes;
}

function problemaDeclarado(constante) {
  const [codigo, campo, estado] = constante.codigoErro ?? constante.argumentos?.[3] ?? [];
  return {
    excecao: (constante.classeErro ?? constante.argumentos[0]).replace(".class", ""),
    titulo: constante.titulo ?? constante.argumentos[1],
    caminho: constante.path ?? constante.argumentos[2],
    codigo: codigo ?? null,
    campo: campo ?? null,
    estado: estado?.split(".").at(-1) ?? null,
    descricao: constante.descricao ?? null,
  };
}

function errosGerais() {
  const caminhos = ["domain", "api/model", "config/serializer"].flatMap((pasta) => arquivos(geral, pasta));
  return {
    excecoes: excecoesDeclaradas(),
    problemas: enumeracao(geral, "api/exceptionhandler/enumeration/ProblemType.java").map(problemaDeclarado),
    mensagensDeRegra: literaisDe(geral, caminhos),
  };
}

function exportarNucleo(banco) {
  const enumeracoes = enumeracoesDe(geral, [
    "api/model/input/basecalculo/enumeration",
    "api/model/input/calculadora/enumeration",
    "domain/model/enumeration",
    "api/exceptionhandler/enumeration/CodigoValidacao.java",
  ]);
  return { tabelas: extrairTabelas(banco, tabelasDoNucleo), regras: regrasGerais(enumeracoes), erros: errosGerais() };
}

function constantesDoSimples() {
  const base = "api/simplesnacional";
  const caminhos = arquivos(simples, `${base}/service`).concat(arquivos(simples, "api/atividadesimples/service"));
  return Object.fromEntries(
    caminhos
      .map((caminho) => [nomeDaClasse(caminho), constantes(simples, caminho)])
      .filter(([, declaradas]) => Object.keys(declaradas).length),
  );
}

function exportarSimples(banco) {
  const base = "api/simplesnacional";
  const tabelas = Object.fromEntries(
    Object.entries(tabelasDoSimples).map(([chave, tabela]) => [
      chave,
      extrair(banco, tabela.origem, colunasDe(banco, tabela)),
    ]),
  );
  const enumeracoes = enumeracoesDe(simples, [
    `${base}/enumeration`,
    `${base}/exceptionhandler/enumeration`,
    "api/atividadesimples/dto/ModoFatorR.java",
  ]);
  const caminhos = arquivos(simples, base).concat(arquivos(simples, "api/atividadesimples"));
  return {
    tabelas,
    regras: { enumeracoes, constantes: constantesDoSimples() },
    erros: { mensagensDeRegra: literaisDe(simples, caminhos) },
  };
}

function versaoDaBase() {
  const banco = new DatabaseSync(caminhoDoBanco, { readOnly: true });
  const ultima = banco
    .prepare("SELECT VRBD_VERSAO_BASE_DADO versao, VRBD_DATA data FROM VERSAO_BASE_DADO ORDER BY VRBD_ID DESC LIMIT 1")
    .get();
  banco.close();
  return ultima;
}

function versaoDoMotor(projeto) {
  const pom = readFileSync(join(pastaFonte, projeto, "pom.xml"), "utf8");
  return pom.replace(/<parent>[\s\S]*?<\/parent>/, "").match(/<version>([^<]+)<\/version>/)[1];
}

function ultimoCommit({ nome, url }) {
  const [commit, data] = executar("git", ["-C", join(pastaFonte, nome), "log", "-1", "--format=%H %cs"]).split(" ");
  return { nome, url, commit, data };
}

export function gravarVersao() {
  const base = versaoDaBase();
  const exportados = ["catalogo", "nucleo", "simples"].map((nome) => `dados/${nome}.json`);
  const versao = {
    motor: versaoDoMotor(geral),
    motorSimples: versaoDoMotor(simples),
    base: base.versao,
    dataBase: String(base.data).slice(0, 10),
    repositorios: repositorios.map(ultimoCommit),
    arquivos: Object.fromEntries(exportados.map((arquivo) => [arquivo, sha256(join(raiz, arquivo))])),
  };
  gravar(join(raiz, "dados/versao.json"), JSON.stringify(ordenar(versao), null, 2) + "\n");
}

export function exportarDados() {
  const banco = new DatabaseSync(caminhoDoBanco, { readOnly: true });
  gravarJson(join(raiz, "dados/nucleo.json"), exportarNucleo(banco));
  gravarJson(join(raiz, "dados/catalogo.json"), extrairTabelas(banco, tabelasDoCatalogo));
  gravarJson(join(raiz, "dados/simples.json"), exportarSimples(banco));
  banco.close();
  gravarVersao();
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) exportarDados();
