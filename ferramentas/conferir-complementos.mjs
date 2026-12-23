import { resolve } from "node:path";
import { lerJson } from "./arquivos.mjs";
import { registros } from "./tabelas.mjs";
import { erros, exigir, preenchido } from "./conferencia.mjs";

const SEM_FIM = "9999-12-31";
const ANO_DO_ADIAMENTO = "2027";
const formaDoPrefixo = { ncm: /^\d{2,8}$/, nbs: /^\d{9}$/ };
const tabelasPorProduto = [
  { ligacao: "aliquotasAdValoremProduto", aliquotas: "aliquotasAdValorem", tipo: "ncm", campo: "adValorem" },
  { ligacao: "aliquotasAdRemProduto", aliquotas: "aliquotasAdRem", tipo: "ncm", campo: "adRem" },
  { ligacao: "aliquotasAdValoremServico", aliquotas: "aliquotasAdValorem", tipo: "nbs", campo: "adValorem" },
];
const tabelasPorClassificacao = [
  { aliquotas: "aliquotasAdValorem", campo: "adValorem" },
  { aliquotas: "aliquotasAdRem", campo: "adRem" },
];

const [arquivoDeComplementos = "dados/complementos.json", arquivoDoNucleo = "dados/nucleo.json"] = process.argv
  .slice(2)
  .map((arquivo) => resolve(arquivo));
const complementos = lerJson(arquivoDeComplementos);
const { tabelas } = lerJson(arquivoDoNucleo);
const catalogo = lerJson("dados/catalogo.json");
const cobranca = complementos.cobranca ?? {};
const DATA = cobranca.inicio ?? "";

const base = (nome) => registros(tabelas[nome]);
const codigosDoCatalogo = (nome, tamanho) =>
  registros(catalogo[nome])
    .filter(({ codigo, inicio }) => codigo.length === tamanho && inicio <= DATA)
    .map(({ codigo }) => codigo);
const codigosPorNomenclatura = { ncm: codigosDoCatalogo("ncm", 8), nbs: codigosDoCatalogo("nbs", 9) };
const unidades = new Set(base("unidadesMedida").map(({ sigla }) => sigla));
const tributos = Object.fromEntries(base("tributos").map(({ sigla, id }) => [sigla, id]));
const avisos = [];

const ehData = (valor) => typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor);
const ehDecimal = (valor) => typeof valor === "string" && /^\d+(\.\d+)?$/.test(valor);
const nomeNoSeletivo = (tipo, codigo) => `Imposto Seletivo ${tipo} ${codigo}`;
const sobrepoe = (um, outro) => um.inicio <= (outro.fim ?? SEM_FIM) && outro.inicio <= (um.fim ?? SEM_FIM);

function conferirPercentual(valor, onde) {
  const valido = ehDecimal(valor) && Number(valor) <= 100;
  exigir(valido, `${onde}: percentual fora de 0 a 100 ou mal escrito: ${valor}`);
}

function conferirFonte(fonte, onde) {
  const completa = preenchido(fonte?.titulo) && ehData(fonte?.data) && /^https:\/\//.test(fonte?.url ?? "");
  exigir(completa, `${onde}: falta fonte com título, data e url`);
}

function conferirVigencia({ inicio, fim }, onde) {
  exigir(ehData(inicio) && (fim === null || (ehData(fim) && inicio <= fim)), `${onde}: vigência inválida`);
}

function conferirTaxaEspecifica({ adRem, unidade }, onde) {
  if (adRem === null) return;
  exigir(ehDecimal(adRem), `${onde}: adRem mal escrito`);
  exigir(unidades.has(unidade), `${onde}: unidade fora da base oficial`);
}

function conferirAdiamento({ inicio, inicioNaLei }, onde) {
  if (!inicio?.startsWith(ANO_DO_ADIAMENTO)) return;
  exigir(ehData(inicioNaLei), `${onde}: falta a data original em inicioNaLei`);
  const esperado = inicioNaLei > cobranca.inicio ? inicioNaLei : cobranca.inicio;
  const divergencia = `${onde}: início ${inicio} diferente de ${esperado}`;
  exigir(inicio === esperado, `${divergencia}, o maior entre inicioNaLei e o início da cobrança`);
}

function periodoComum(complemento, oficial) {
  const inicio = complemento.inicio > oficial.inicio ? complemento.inicio : oficial.inicio;
  const fim = (complemento.fim ?? SEM_FIM) < (oficial.fim ?? SEM_FIM) ? complemento.fim : oficial.fim;
  const ate = fim && fim !== SEM_FIM ? `a ${fim}` : "em diante";
  return `de ${inicio} ${ate}`;
}

function confrontarComOficial({ tributo, complemento, oficial, campo, valor, valorOficial }) {
  const onde = `${tributo} ${periodoComum(complemento, oficial)}`;
  if (valor !== null && Number(valor) === Number(valorOficial)) {
    avisos.push(`${onde}: a base oficial já traz ${campo} ${valorOficial}, igual ao complemento, que pode sair`);
    return;
  }
  const divergencia = `${onde}: ${campo} oficial ${valorOficial}, nosso ${valor ?? "sem valor"}`;
  erros.push(`${divergencia}; alguém precisa decidir qual vale antes de entregar`);
}

function conferirCobranca() {
  exigir(ehData(cobranca.inicio), "cobranca: falta a data de início");
  exigir(["provisoria", "confirmada"].includes(cobranca.situacao), "cobranca: situação desconhecida");
  exigir(preenchido(cobranca.texto) && preenchido(cobranca.antes), "cobranca: falta texto");
  conferirFonte(cobranca.fonte, "cobranca");
}

function confrontarComReferencia(aliquota, referencias) {
  for (const referencia of referencias) {
    const mesmoTributo = referencia.tributo === tributos[aliquota.tributo];
    if (!mesmoTributo || referencia.valor === null || !sobrepoe(aliquota, referencia)) continue;
    confrontarComOficial({
      tributo: aliquota.tributo,
      complemento: aliquota,
      oficial: referencia,
      campo: "valor",
      valor: aliquota.valor,
      valorOficial: referencia.valor,
    });
  }
}

function conferirAliquotas(aliquotas) {
  const referencias = base("aliquotasReferencia");
  for (const aliquota of aliquotas) {
    const onde = `aliquota ${aliquota.tributo} ${aliquota.inicio}`;
    exigir(tributos[aliquota.tributo] !== undefined, `${onde}: tributo desconhecido`);
    conferirPercentual(aliquota.valor, onde);
    conferirVigencia(aliquota, onde);
    conferirAdiamento(aliquota, onde);
    conferirFonte(aliquota.fonte, onde);
    confrontarComReferencia(aliquota, referencias);
  }
}

const doSeletivoComValor = (aliquota) => aliquota?.tributo === tributos.IS && aliquota.valor !== null;

function oficiaisDoSeletivoPorProduto() {
  return tabelasPorProduto.map(({ ligacao, aliquotas, tipo, campo }) => {
    const porId = new Map(base(aliquotas).map((aliquota) => [aliquota.id, aliquota]));
    const vinculos = base(ligacao)
      .map((vinculo) => ({ ...vinculo, oficial: porId.get(vinculo.aliquota) }))
      .filter(({ oficial }) => doSeletivoComValor(oficial));
    return { tipo, campo, vinculos };
  });
}

function oficiaisDoSeletivoPorClassificacao() {
  return tabelasPorClassificacao.flatMap(({ aliquotas, campo }) =>
    base(aliquotas)
      .filter((aliquota) => doSeletivoComValor(aliquota) && aliquota.classificacao != null)
      .map((aliquota) => ({ ...aliquota, campo })),
  );
}

function codigosCobertos(linha, tipo, onde) {
  const prefixo = linha[tipo];
  exigir(typeof prefixo === "string" && formaDoPrefixo[tipo].test(prefixo), `${onde}: código mal escrito`);
  const existentes = codigosPorNomenclatura[tipo].filter((codigo) => codigo.startsWith(prefixo));
  exigir(existentes.length > 0, `${onde}: código não existe no catálogo em ${DATA}`);
  for (const excecao of linha.excecoes) {
    const dentro = excecao.startsWith(prefixo) && existentes.some((codigo) => codigo.startsWith(excecao));
    exigir(dentro, `${onde}: exceção ${excecao} não existe dentro do prefixo`);
  }
  const cobertos = existentes.filter((codigo) => !linha.excecoes.some((excecao) => codigo.startsWith(excecao)));
  exigir(cobertos.length > 0, `${onde}: exceções não deixam nenhum código`);
  return cobertos;
}

function conferirLinhaDoSeletivo(linha, onde) {
  conferirVigencia(linha, onde);
  conferirAdiamento(linha, onde);
  conferirFonte(linha.fonte, onde);
  exigir(preenchido(linha.fonte?.trecho), `${onde}: fonte sem trecho`);
  exigir(preenchido(linha.descricao), `${onde}: falta descrição`);
  exigir(linha.condicional === preenchido(linha.condicao), `${onde}: condicional e condicao não combinam`);
  for (const taxa of [linha, ...(linha.variantes ?? [])]) {
    conferirPercentual(taxa.adValorem, onde);
    conferirTaxaEspecifica(taxa, onde);
  }
}

function registrarCobertura(cobertura, cobertos, linha, onde) {
  for (const codigo of cobertos) {
    const anteriores = cobertura.get(codigo) ?? [];
    const outra = anteriores.find((anterior) => sobrepoe(anterior, linha));
    exigir(!outra, `${onde}: ${codigo} também está em ${outra?.ncm ?? outra?.nbs}`);
    cobertura.set(codigo, [...anteriores, linha]);
  }
}

function confrontarPorProduto(linha, tipo, cobertos, tabelasOficiais) {
  for (const { campo, vinculos } of tabelasOficiais.filter((tabela) => tabela.tipo === tipo)) {
    for (const vinculo of vinculos) {
      const atinge = cobertos.some((codigo) => codigo.startsWith(vinculo[tipo]));
      if (!atinge || !sobrepoe(linha, vinculo) || !sobrepoe(linha, vinculo.oficial)) continue;
      confrontarComOficial({
        tributo: nomeNoSeletivo(tipo, vinculo[tipo]),
        complemento: linha,
        oficial: vinculo.oficial,
        campo,
        valor: linha[campo],
        valorOficial: vinculo.oficial.valor,
      });
    }
  }
}

function confrontarPorClassificacao(linha, tributo, aliquotasOficiais) {
  for (const oficial of aliquotasOficiais.filter((aliquota) => sobrepoe(linha, aliquota))) {
    const { campo, valor: valorOficial } = oficial;
    confrontarComOficial({ tributo, complemento: linha, oficial, campo, valor: linha[campo], valorOficial });
  }
}

function conferirSeletivo(seletivo) {
  exigir(seletivo.length > 0, "seletivo: lista vazia");
  const porProduto = oficiaisDoSeletivoPorProduto();
  const porClassificacao = oficiaisDoSeletivoPorClassificacao();
  const cobertura = new Map();
  for (const linha of seletivo) {
    const tipo = linha.ncm === undefined ? "nbs" : "ncm";
    const onde = `seletivo ${tipo} ${linha[tipo]}`;
    const cobertos = codigosCobertos(linha, tipo, onde);
    conferirLinhaDoSeletivo(linha, onde);
    registrarCobertura(cobertura, cobertos, linha, onde);
    confrontarPorProduto(linha, tipo, cobertos, porProduto);
    confrontarPorClassificacao(linha, nomeNoSeletivo(tipo, linha[tipo]), porClassificacao);
  }
  return cobertura;
}

function conferirCodigoSemPercentual(prefixo, linha, cobertura, onde) {
  const existentes = codigosPorNomenclatura.ncm.filter((codigo) => codigo.startsWith(prefixo));
  const existe = formaDoPrefixo.ncm.test(prefixo) && existentes.length > 0;
  exigir(existe, `${onde}: código ${prefixo} não existe no catálogo em ${DATA}`);
  for (const codigo of existentes) {
    const comPercentual = (cobertura.get(codigo) ?? []).some((coberta) => sobrepoe(coberta, linha));
    exigir(!comPercentual, `${onde}: ${codigo} também tem percentual no seletivo`);
  }
}

function conferirSemPercentualFixo(linhas, cobertura) {
  exigir(linhas.length > 0, "seletivoSemPercentualFixo: lista vazia");
  for (const linha of linhas) {
    const onde = `seletivoSemPercentualFixo ${linha.descricao}`;
    conferirVigencia(linha, onde);
    conferirAdiamento(linha, onde);
    conferirFonte(linha.fonte, onde);
    exigir(preenchido(linha.texto), `${onde}: falta o motivo`);
    const comCodigos = Array.isArray(linha.ncm) && linha.ncm.length > 0 && Array.isArray(linha.excecoes);
    exigir(comCodigos, `${onde}: faltam os códigos`);
    for (const prefixo of linha.ncm ?? []) conferirCodigoSemPercentual(prefixo, linha, cobertura, onde);
  }
}

conferirCobranca();
conferirAliquotas(complementos.aliquotas ?? []);
const seletivo = complementos.seletivo ?? [];
const cobertura = conferirSeletivo(seletivo);
conferirSemPercentualFixo(complementos.seletivoSemPercentualFixo ?? [], cobertura);

for (const aviso of new Set(avisos)) console.warn(`aviso: ${aviso}`);
if (erros.length) {
  console.error([...new Set(erros)].join("\n"));
  process.exit(1);
}
console.log(
  `complementos conferidos: ${complementos.aliquotas.length} alíquotas, ` +
    `${seletivo.length} linhas do seletivo, ${cobertura.size} códigos cobertos`,
);
