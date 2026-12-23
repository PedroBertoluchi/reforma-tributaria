import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pastaFonte } from "./motor-oficial.mjs";
import { comparar } from "./ordem.mjs";

const formasDeSimbolo = [
  /\/\*[\s\S]*?\*\//,
  /\/\/[^\n]*/,
  /"""[\s\S]*?"""/,
  /"(?:\\.|[^"\\\n])*"/,
  /'(?:\\.|[^'\\\n])+'/,
  /[A-Za-z_$][\w$]*/,
  /\d[\d_]*(?:\.\d+)?[LlDdFf]?/,
  /->/,
  /::/,
  /\S/,
];
const padraoDeSimbolo = new RegExp(formasDeSimbolo.map((forma) => forma.source).join("|"), "g");

const excecoesDeValidacao = new Set([
  "ErroGenericoValidacaoException",
  "CampoInvalidoException",
  "ErroBaseCalculoNfse",
  "NomenclaturaException",
  "RuntimeException",
]);
const anotacoesDeRestricao = new Set([
  "NotNull",
  "NotBlank",
  "NotEmpty",
  "Size",
  "Min",
  "Max",
  "DecimalMin",
  "DecimalMax",
  "Pattern",
  "Digits",
  "Positive",
  "PositiveOrZero",
  "Valid",
]);

const literaisDeJava = { true: true, false: false, null: null };

const ehTexto = (lexema) => lexema?.startsWith('"');
const ehNumero = (lexema) => /^\d/.test(lexema);
const ehConjunto = (lexemas) => lexemas[0] === "Set" && lexemas[2] === "of";
const ehConcatenacao = (lexemas) => lexemas.every((lexema, i) => (i % 2 ? lexema === "+" : ehTexto(lexema)));

const caminhoDoFonte = (projeto, caminho) => join(pastaFonte, projeto, "src/main/java/br/gov/serpro/rtc", caminho);
const nomeDaClasse = (caminho) => caminho.split("/").at(-1).replace(".java", "");

export function simbolos(projeto, caminho) {
  const fonte = readFileSync(caminhoDoFonte(projeto, caminho), "utf8");
  return (fonte.match(padraoDeSimbolo) ?? []).filter((lexema) => !lexema.startsWith("//") && !lexema.startsWith("/*"));
}

export function arquivos(projeto, pasta) {
  return readdirSync(caminhoDoFonte(projeto, pasta), { recursive: true })
    .map((arquivo) => arquivo.replaceAll("\\", "/"))
    .filter((arquivo) => arquivo.endsWith(".java"))
    .sort(comparar)
    .map((arquivo) => `${pasta}/${arquivo}`);
}

export function texto(literal) {
  return JSON.parse(literal.replace(/\\'/g, "'"));
}

function fimDoBloco(lexemas, abre) {
  let nivel = 0;
  for (let i = abre; i < lexemas.length; i++) {
    if ("([{".includes(lexemas[i])) nivel++;
    else if (")]}".includes(lexemas[i]) && --nivel === 0) return i;
  }
  throw new Error("bloco sem fechamento");
}

function separarPorVirgula(lexemas) {
  const trechos = [[]];
  let nivel = 0;
  for (const lexema of lexemas) {
    if ("([{<".includes(lexema)) nivel++;
    else if (")]}>".includes(lexema)) nivel--;
    if (lexema === "," && nivel === 0) trechos.push([]);
    else trechos.at(-1).push(lexema);
  }
  return trechos.filter((trecho) => trecho.length);
}

function valorSimples(lexema) {
  if (Object.hasOwn(literaisDeJava, lexema)) return literaisDeJava[lexema];
  if (ehNumero(lexema)) return Number(lexema.replace(/[_LlDdFf]/g, ""));
  return lexema;
}

function valorDaConstrucao(lexemas) {
  const abre = lexemas.indexOf("(");
  if (lexemas[abre - 1] === "BigDecimal") return texto(lexemas[abre + 1]);
  return separarPorVirgula(lexemas.slice(abre + 1, -1)).map(valorLiteral);
}

function valorLiteral(lexemas) {
  if (ehConcatenacao(lexemas)) {
    const parcelas = lexemas.filter((_, i) => i % 2 === 0);
    return parcelas.map(texto).join("");
  }
  if (lexemas.length === 1) return valorSimples(lexemas[0]);
  if (ehConjunto(lexemas)) return separarPorVirgula(lexemas.slice(4, -1)).map(valorLiteral);
  if (lexemas[0] === "new") return valorDaConstrucao(lexemas);
  return lexemas.join("");
}

function lerAnotacao(lexemas, arroba) {
  const nome = lexemas[arroba + 1];
  const abre = arroba + 2;
  if (lexemas[abre] !== "(") return { nome, argumentos: [], ultimo: arroba + 1 };
  const fecha = fimDoBloco(lexemas, abre);
  return { nome, argumentos: separarPorVirgula(lexemas.slice(abre + 1, fecha)), ultimo: fecha };
}

function lerNomeJson(lexemas, inicio) {
  let i = inicio;
  let nomeJson;
  while (lexemas[i] === "@") {
    const { nome, argumentos, ultimo } = lerAnotacao(lexemas, i);
    if (nome === "JsonProperty" && argumentos.length) nomeJson = texto(argumentos[0][0]);
    i = ultimo + 1;
  }
  return { nomeJson, posicaoDoNome: i };
}

function primeiroRetorno(lexemas, abre, fecha) {
  const retorno = lexemas.indexOf("return", abre);
  return retorno > 0 && retorno < fecha ? lexemas[retorno + 1] : undefined;
}

function lerConstante(lexemas, inicio) {
  const { nomeJson, posicaoDoNome } = lerNomeJson(lexemas, inicio);
  const constante = { nome: lexemas[posicaoDoNome], argumentos: [], nomeJson };
  let i = posicaoDoNome + 1;
  if (lexemas[i] === "(") {
    const fecha = fimDoBloco(lexemas, i);
    constante.argumentos = separarPorVirgula(lexemas.slice(i + 1, fecha)).map(valorLiteral);
    i = fecha + 1;
  }
  if (lexemas[i] === "{") {
    const fecha = fimDoBloco(lexemas, i);
    constante.equivalente = primeiroRetorno(lexemas, i, fecha);
    i = fecha + 1;
  }
  if (lexemas[i] === ",") i++;
  return { constante, proximo: i };
}

function lerConstantes(lexemas, inicio) {
  const declaradas = [];
  let i = inicio;
  while (i < lexemas.length && lexemas[i] !== ";" && lexemas[i] !== "}") {
    const { constante, proximo } = lerConstante(lexemas, i);
    declaradas.push(constante);
    i = proximo;
  }
  return declaradas;
}

function parametrosDosConstrutores(lexemas, nome) {
  const listas = [];
  for (let i = 0; i < lexemas.length; i++) {
    if (lexemas[i] !== nome || lexemas[i + 1] !== "(" || lexemas[i - 1] === "new") continue;
    const fecha = fimDoBloco(lexemas, i + 1);
    if (lexemas[fecha + 1] !== "{") continue;
    listas.push(separarPorVirgula(lexemas.slice(i + 2, fecha)).map((parametro) => parametro.at(-1)));
  }
  return listas;
}

function camposFinais(lexemas) {
  return lexemas.flatMap((lexema, i) => {
    const declaraCampo = lexema === "private" && lexemas[i + 1] === "final" && lexemas[i + 4] === ";";
    return declaraCampo ? [lexemas[i + 3]] : [];
  });
}

function listasDeParametros(lexemas, nome) {
  return [...parametrosDosConstrutores(lexemas, nome), camposFinais(lexemas)];
}

function corposDosPredicados(lexemas) {
  const semParametros = ["(", ")", "{", "return"];
  const corpos = {};
  for (let i = 0; i < lexemas.length; i++) {
    if (lexemas[i] !== "boolean" || !semParametros.every((esperado, j) => lexemas[i + 2 + j] === esperado)) continue;
    corpos[lexemas[i + 1]] = lexemas.slice(i + 6, lexemas.indexOf(";", i + 6));
  }
  return corpos;
}

function interpretarTermo(termo, corpos) {
  const [primeiro, operador, igual, comparada] = termo;
  if (termo.length === 4 && primeiro === "this" && igual === "=") {
    return (constante) => (operador === "=") === (constante === comparada);
  }
  if (termo.length === 3 && corpos[primeiro] && operador === "(") return interpretarPredicado(corpos[primeiro], corpos);
  return null;
}

function interpretarPredicado(corpo, corpos) {
  const termos = corpo.join(" ").split(" | | ");
  const testes = termos.map((termo) => interpretarTermo(termo.split(" "), corpos));
  return testes.includes(null) ? null : (constante) => testes.some((teste) => teste(constante));
}

function predicadosDoEnum(lexemas) {
  const corpos = corposDosPredicados(lexemas);
  const predicados = {};
  for (const [nome, corpo] of Object.entries(corpos)) {
    const predicado = interpretarPredicado(corpo, corpos);
    if (predicado) predicados[nome] = predicado;
  }
  return predicados;
}

function nomearArgumentos(argumentos, listas) {
  const parametros = listas.find((lista) => lista.length === argumentos.length);
  if (parametros) return Object.fromEntries(parametros.map((parametro, i) => [parametro, argumentos[i]]));
  return argumentos.length ? { argumentos } : {};
}

function montarConstante({ nome, argumentos, nomeJson, equivalente }, listas, predicados) {
  const campos = nomearArgumentos(argumentos, listas);
  for (const [predicado, vale] of Object.entries(predicados)) campos[predicado] = vale(nome);
  if (nomeJson !== undefined) campos.json = nomeJson;
  if (equivalente !== undefined && equivalente !== "this") campos.equivalente = equivalente;
  return { nome, ...campos };
}

export function enumeracao(projeto, caminho, nome = nomeDaClasse(caminho)) {
  const lexemas = simbolos(projeto, caminho);
  const declaracao = lexemas.findIndex((lexema, i) => lexema === "enum" && lexemas[i + 1] === nome);
  if (declaracao < 0) throw new Error(`enum ${nome} não encontrado em ${caminho}`);
  const declaradas = lerConstantes(lexemas, lexemas.indexOf("{", declaracao) + 1);
  if (!declaradas.length) throw new Error(`enum ${nome} vazio em ${caminho}`);
  const listas = listasDeParametros(lexemas, nome);
  const predicados = predicadosDoEnum(lexemas);
  return declaradas.map((constante) => montarConstante(constante, listas, predicados));
}

function valorDaConstante(corpo, anteriores) {
  const formato = corpo.indexOf("formatted");
  if (formato <= 0) return valorLiteral(corpo);
  const modelo = valorLiteral(corpo.slice(0, formato - 1));
  return corpo
    .slice(formato + 2, -1)
    .filter((lexema) => lexema !== ",")
    .reduce((mensagem, argumento) => mensagem.replace(/%[sd]/, anteriores[argumento] ?? argumento), modelo);
}

function ehValorConstante(corpo) {
  const ehDecimal = corpo[0] === "new" && corpo[1] === "BigDecimal";
  return ehTexto(corpo[0]) || ehNumero(corpo[0]) || ehConjunto(corpo) || ehDecimal;
}

export function constantes(projeto, caminho) {
  const lexemas = simbolos(projeto, caminho);
  const valores = {};
  for (let i = 0; i < lexemas.length; i++) {
    if (lexemas[i] !== "static" || lexemas[i + 1] !== "final") continue;
    const fim = lexemas.indexOf(";", i);
    const igual = lexemas.indexOf("=", i);
    if (igual < 0 || igual > fim) continue;
    const corpo = lexemas.slice(igual + 1, fim);
    if (ehValorConstante(corpo)) valores[lexemas[igual - 1]] = valorDaConstante(corpo, valores);
  }
  return valores;
}

function mensagemPadrao(lexemas) {
  let mensagem;
  for (let i = 0; i < lexemas.length; i++) {
    if (lexemas[i] !== "super" || lexemas[i + 1] !== "(" || !ehTexto(lexemas[i + 2])) continue;
    mensagem = valorLiteral(separarPorVirgula(lexemas.slice(i + 2, fimDoBloco(lexemas, i + 1)))[0]);
  }
  return mensagem;
}

export function excecao(projeto, caminho) {
  const lexemas = simbolos(projeto, caminho);
  const mensagens = Object.fromEntries(
    Object.entries(constantes(projeto, caminho)).filter(
      ([nome, valor]) => typeof valor === "string" && /MESSAGE|MENSAGEM/.test(nome),
    ),
  );
  const padrao = mensagemPadrao(lexemas);
  if (padrao !== undefined) mensagens.padrao = padrao;
  const heranca = lexemas.indexOf("extends");
  return { classe: nomeDaClasse(caminho), pai: heranca < 0 ? null : lexemas[heranca + 1], mensagens };
}

function textosLiterais(lexemas) {
  const textos = [];
  for (let i = 0; i < lexemas.length; i++) {
    if (!ehTexto(lexemas[i])) continue;
    let unido = texto(lexemas[i]);
    while (lexemas[i + 1] === "+" && ehTexto(lexemas[i + 2])) {
      i += 2;
      unido += texto(lexemas[i]);
    }
    textos.push(unido);
  }
  return textos;
}

function lancamentoEm(lexemas, i) {
  if (lexemas[i] === "new" && excecoesDeValidacao.has(lexemas[i + 1])) {
    return { excecao: lexemas[i + 1], abre: i + 2 };
  }
  const coletado =
    /^addErroValidacao/.test(lexemas[i]) || (lexemas[i] === "de" && lexemas[i - 2] === "ErroGlobalSimples");
  return coletado ? { excecao: lexemas[i], abre: i + 1 } : null;
}

export function literaisLancados(projeto, caminho) {
  const lexemas = simbolos(projeto, caminho);
  const lancados = [];
  for (let i = 0; i < lexemas.length; i++) {
    const lancamento = lancamentoEm(lexemas, i);
    if (!lancamento || lexemas[lancamento.abre] !== "(") continue;
    const fecha = fimDoBloco(lexemas, lancamento.abre);
    const textos = textosLiterais(lexemas.slice(lancamento.abre + 1, fecha));
    if (textos.length) lancados.push({ excecao: lancamento.excecao, textos });
  }
  return lancados;
}

function regraDaAnotacao({ nome, argumentos }) {
  const opcoes = {};
  for (const argumento of argumentos) {
    if (argumento[1] === "=") opcoes[argumento[0]] = valorLiteral(argumento.slice(2));
    else opcoes.value = valorLiteral(argumento);
  }
  return { regra: nome, ...opcoes };
}

export function restricoes(projeto, caminho) {
  const lexemas = simbolos(projeto, caminho);
  const campos = {};
  let pendentes = [];
  for (let i = lexemas.indexOf("class"); i < lexemas.length; i++) {
    if (lexemas[i] === "@") {
      const anotacao = lerAnotacao(lexemas, i);
      if (anotacoesDeRestricao.has(anotacao.nome)) pendentes.push(regraDaAnotacao(anotacao));
      i = anotacao.ultimo;
      continue;
    }
    if (lexemas[i] !== "private" || lexemas[i + 1] === "static") continue;
    let fim = i;
    while (![";", "=", "("].includes(lexemas[fim])) fim++;
    if (lexemas[fim] !== "(") {
      const tipo = lexemas.slice(i + 1, fim - 1).filter((lexema) => lexema !== "final");
      campos[lexemas[fim - 1]] = { tipo: tipo.join(""), restricoes: pendentes };
    }
    pendentes = [];
  }
  return campos;
}
