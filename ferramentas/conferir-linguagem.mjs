import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { lerJson, raiz } from "./arquivos.mjs";
import { registros, vigente } from "./tabelas.mjs";
import { erros, exigir, preenchido } from "./conferencia.mjs";

const DATA = "2027-01-15";
const CONSUMO = "CBS";
const SELETIVO = "IS";
const TRIBUTACAO_INTEGRAL = "000001";
const TRATAMENTOS_OBRIGATORIOS = [TRIBUTACAO_INTEGRAL, "200047"];
const VENDA_COMUM = "Venda comum, sem redução";
const ISENCAO = "isento";
const LIMITE_DO_NOME = 60;
const PREFIXOS_DE_REMEDIO = ["300212", "300213", "300214", "300215", "300241", "3003", "3004", "300660"];
const CESTA_BASICA = [
  ...["100620", "100630", "10064000"],
  ...["04011010", "04011090", "04012010", "04012090", "04014010", "04015010"],
  ...["04021010", "04021090", "04022110", "04022120", "04022910", "04022920"],
  ...["19011010", "19011090", "21069090", "04051000", "15171000"],
  ...["07133319", "07133329", "07133399", "07133590", "0901", "21011", "15132120", "11062000", "19030000"],
  ...["11022000", "11031300", "11041900", "11042300", "11010010", "17011400", "17019900", "19021"],
  ...["19059090", "19012010", "19012090", "11041200", "11042200", "11029000"],
  ...["0201", "0202", "0203", "0204", "0206", "0207", "0209", "0210", "0302", "0303", "0304"],
  ...["04061010", "04061090", "04062000", "04069010", "04069020", "04069030", "25010020", "25010090"],
  ...["0903", "19019090"],
];
const HORTICOLAS_FRUTAS_E_OVOS = [
  ...["04072", "0701", "0702", "0703", "0704", "0705", "0706", "0707", "0708", "0709", "0710"],
  ...["0803", "0804", "0805", "0806", "0807", "0808", "0809", "0810", "0811", "06", "0714", "08011"],
];
const ALIMENTOS_COM_REDUCAO = [
  ...["03061", "03063", "03073", "03074", "03075", "03079", "0403", "22029900", "0409"],
  ...["1101", "1102", "1105", "1106", "1208", "1103", "11041", "11042", "11081200"],
  ...["150790", "1508", "1511", "1512", "1513", "1514", "1515", "19022000", "19023000", "2009", "2008"],
  ...["19059010", "20029000", "07", "08", "10", "12", "2004", "2005", "20021000"],
];
const HIGIENE_E_LIMPEZA = ["34011190", "33061000", "96032100", "48181000", "38089419", "34011900", "96190000"];
const reducaoPorClassificacao = {
  "011002": { reducao: 60, prefixos: ["109101"] },
  200003: { reducao: 100, prefixos: CESTA_BASICA },
  200009: { reducao: 100, prefixos: PREFIXOS_DE_REMEDIO },
  200010: { reducao: 100, prefixos: PREFIXOS_DE_REMEDIO },
  200013: { reducao: 100, prefixos: ["96190000"] },
  200014: { reducao: 100, prefixos: HORTICOLAS_FRUTAS_E_OVOS },
  200015: { reducao: 100, prefixos: ["8703"] },
  200026: { reducao: 80, prefixos: ["11002"] },
  200027: { reducao: 70, prefixos: ["11002"] },
  200032: { reducao: 60, prefixos: PREFIXOS_DE_REMEDIO },
  200034: { reducao: 60, prefixos: ALIMENTOS_COM_REDUCAO },
  200035: { reducao: 60, prefixos: HIGIENE_E_LIMPEZA },
  200029: { reducao: 60, prefixos: ["1230", "126030000"] },
  200036: { reducao: 60, prefixos: ["03", "09101100"] },
  200041: { reducao: 60, prefixos: ["122051200"] },
  200046: { reducao: 50, prefixos: ["101"] },
  200047: { reducao: 40, prefixos: ["1030110", "103012", "103019"] },
  200048: { reducao: 40, prefixos: ["10303"] },
  200049: { reducao: 40, prefixos: ["10402"] },
  200050: { reducao: 40, prefixos: ["104023100"] },
  200052: { reducao: 30, prefixos: ["113", "11402", "11403", "11405", "126023"] },
  400001: { reducao: ISENCAO, prefixos: ["10401"] },
  410008: { reducao: ISENCAO, prefixos: ["4901", "4902"] },
};

const linguagem = lerJson("dados/linguagem.json");
const { tabelas } = lerJson("dados/nucleo.json");
const linhas = (nome) => registros(tabelas[nome]);
const emVigor = vigente(DATA);
const vigentes = (nome) => linhas(nome).filter(emVigor);

const classificacoes = vigentes("classificacoes");
const situacoes = linhas("situacoesTributarias");
const ligacoesDeTributo = vigentes("tributosSituacoes");
const idDoSeletivo = linhas("tributos").find(({ sigla }) => sigla === SELETIVO).id;

function lerNomenclatura(tipo, tamanho, tabelaDeExcecoes) {
  return {
    codigos: new Set(vigentes(tipo).map(({ codigo }) => codigo)),
    ligacoes: vigentes(`${tipo}Aplicavel`),
    excecoes: linhas(tabelaDeExcecoes),
    tamanho,
  };
}

const nomenclaturas = {
  ncm: lerNomenclatura("ncm", 8, "excecoesNcmAplicavel"),
  nbs: lerNomenclatura("nbs", 9, "excecoesNbsAplicavel"),
};

function tributoDe({ situacao }) {
  const ehSeletivo = ligacoesDeTributo.some(
    (ligacao) => ligacao.situacao === situacao && ligacao.tributo === idDoSeletivo,
  );
  return ehSeletivo ? SELETIVO : CONSUMO;
}

function classificacaoVigente(codigo, tributo) {
  return classificacoes.find(
    (classificacao) => classificacao.codigo === codigo && tributoDe(classificacao) === tributo,
  );
}

const ligadaA = ({ ligacoes }, classificacao) => ligacoes.some((ligacao) => ligacao.classificacao === classificacao.id);

function aceita(tipo, codigo, classificacao) {
  const { ligacoes, excecoes } = nomenclaturas[tipo];
  const daClassificacao = ligacoes.filter((ligacao) => ligacao.classificacao === classificacao.id);
  if (!daClassificacao.length) return true;
  const queCasam = daClassificacao.filter((ligacao) => codigo.startsWith(ligacao[tipo]));
  const excecoesDe = (ligacao) => excecoes.filter((excecao) => excecao.vinculo === ligacao.id);
  const excetuado = queCasam.some((ligacao) =>
    excecoesDe(ligacao).some((excecao) => emVigor(excecao) && codigo.startsWith(excecao[tipo])),
  );
  const livre = queCasam.some((ligacao) => {
    const daLigacao = excecoesDe(ligacao);
    return !daLigacao.length || daLigacao.some((excecao) => !emVigor(excecao));
  });
  return queCasam.length > 0 && (!excetuado || livre);
}

function conferirTamanhoDosNomes(valor, onde) {
  if (!valor || typeof valor !== "object") return;
  for (const [chave, filho] of Object.entries(valor)) {
    if (chave === "nome" && typeof filho === "string") {
      exigir([...filho].length <= LIMITE_DO_NOME, `${onde}.nome: mais de ${LIMITE_DO_NOME} caracteres`);
    }
    conferirTamanhoDosNomes(filho, `${onde}.${chave}`);
  }
}

function conferirPerguntas({ perguntas = {} }, classificacao, onde) {
  for (const [prefixo, texto] of Object.entries(perguntas)) {
    exigir(preenchido(texto), `${onde}: pergunta de ${prefixo} vazia`);
    const alcancado = ([tipo, { ligacoes }]) =>
      ligacoes
        .filter((ligacao) => ligacao.classificacao === classificacao?.id)
        .some((ligacao) => ligacao[tipo].startsWith(prefixo) || prefixo.startsWith(ligacao[tipo]));
    const ligado = Object.entries(nomenclaturas).some(alcancado);
    exigir(ligado, `${onde}: pergunta de ${prefixo} não está ligada na base`);
  }
}

function conferirTextosDoTratamento({ nome, condicional, pergunta, base }, onde) {
  exigir(nome === null || preenchido(nome), `${onde}: nome inválido`);
  exigir(typeof condicional === "boolean", `${onde}: condicional ausente`);
  if (condicional) exigir(preenchido(pergunta), `${onde}: condicional sem pergunta`);
  if (base === null) {
    exigir(nome === null, `${onde}: nome sem base legal`);
    return;
  }
  const comLink = preenchido(base?.artigo) && base.link?.startsWith("https://www.planalto.gov.br/");
  exigir(comLink, `${onde}: base sem artigo ou sem link do planalto`);
}

function ligadoNaBase(prefixo, classificacao) {
  return Object.entries(nomenclaturas).some(
    ([tipo, { ligacoes, codigos, tamanho }]) =>
      ligacoes.some((ligacao) => ligacao.classificacao === classificacao.id && prefixo.startsWith(ligacao[tipo])) &&
      [...codigos].some(
        (codigo) => codigo.length === tamanho && codigo.startsWith(prefixo) && aceita(tipo, codigo, classificacao),
      ),
  );
}

function conferirAplicacaoDireta({ condicional, direto }, classificacao, onde) {
  for (const prefixo of direto ?? []) {
    exigir(condicional, `${onde}: direto só vale para condicional`);
    const ligado = classificacao && ligadoNaBase(prefixo, classificacao);
    exigir(ligado, `${onde}: direto ${prefixo} não está ligado na base`);
  }
}

function conferirTratamentos(lista, tributo, rotulo) {
  const vistos = new Set();
  for (const tratamento of linguagem[lista] ?? []) {
    const onde = `${rotulo} ${tratamento.cClassTrib}`;
    exigir(!vistos.has(tratamento.cClassTrib), `${onde}: repetido`);
    vistos.add(tratamento.cClassTrib);
    const classificacao = classificacaoVigente(tratamento.cClassTrib, tributo);
    exigir(classificacao, `${onde}: cClassTrib não existe ou não vigora em ${DATA}`);
    conferirTextosDoTratamento(tratamento, onde);
    conferirPerguntas(tratamento, classificacao, onde);
    conferirAplicacaoDireta(tratamento, classificacao, onde);
  }
  return vistos;
}

function conferirCoberturaDaBase(tratados, tratadosDoSeletivo) {
  for (const codigo of TRATAMENTOS_OBRIGATORIOS) exigir(tratados.has(codigo), `tratamento ${codigo}: sem entrada`);
  for (const [tipo, { ligacoes }] of Object.entries(nomenclaturas)) {
    for (const ligacao of ligacoes) {
      const classificacao = classificacoes.find(({ id }) => id === ligacao.classificacao);
      if (!classificacao) continue;
      const { codigo } = classificacao;
      const tributo = tributoDe(classificacao);
      const lista = tributo === SELETIVO ? tratadosDoSeletivo : tratados;
      exigir(lista.has(codigo), `cClassTrib ${codigo} (${tributo}) ligado a ${tipo} sem entrada`);
      const semTratamento = classificacaoVigente(codigo, CONSUMO) && !tratados.has(codigo);
      exigir(!semTratamento, `cClassTrib ${codigo} ligado a ${tipo} sem entrada em tratamentos`);
    }
  }
}

function conferirCodigo(onde, { tipo, codigo, cClassTrib }, tratados) {
  const nomenclatura = nomenclaturas[tipo];
  exigir(nomenclatura, `${onde}: tipo inválido`);
  if (!nomenclatura) return;
  const existe = codigo?.length === nomenclatura.tamanho && nomenclatura.codigos.has(codigo);
  exigir(existe, `${onde}: código ${codigo} não existe ou não vigora em ${DATA}`);
  if (cClassTrib === undefined) return;
  const classificacao = classificacaoVigente(cClassTrib, CONSUMO);
  exigir(classificacao && tratados.has(cClassTrib), `${onde}: cClassTrib ${cClassTrib} sem tratamento vigente`);
  if (!classificacao || !existe) return;
  const restrita = Object.values(nomenclaturas).some((outra) => ligadaA(outra, classificacao));
  const vale = (!restrita || ligadaA(nomenclatura, classificacao)) && aceita(tipo, codigo, classificacao);
  exigir(vale, `${onde}: cClassTrib ${cClassTrib} não vale para o código ${codigo}`);
}

function conferirPopular(popular, onde, tratados) {
  const { termos, tipo, codigo, opcoes } = popular;
  const curto = (termo) => preenchido(termo) && [...termo].length <= LIMITE_DO_NOME;
  exigir(
    Array.isArray(termos) && termos.every(curto),
    `${onde}: termo vazio ou com mais de ${LIMITE_DO_NOME} caracteres`,
  );
  exigir((codigo === undefined) !== (opcoes === undefined), `${onde}: precisa de codigo ou de opcoes`);
  if (!opcoes) {
    conferirCodigo(onde, popular, tratados);
    return;
  }
  exigir(opcoes.length >= 2 && opcoes.length <= 4, `${onde}: opcoes fora de 2 a 4`);
  for (const opcao of opcoes) {
    exigir(preenchido(opcao.rotulo), `${onde}: opção sem rótulo`);
    conferirCodigo(onde, { tipo, codigo: opcao.codigo, cClassTrib: opcao.cClassTrib }, tratados);
  }
}

function conferirPopulares(populares, tratados) {
  exigir(populares.length >= 200 && populares.length <= 500, `populares: ${populares.length} nomes, fora de 200 a 500`);
  const nomes = new Set();
  for (const popular of populares) {
    const onde = `popular ${popular.nome}`;
    const nome = popular.nome?.toLowerCase();
    exigir(preenchido(popular.nome) && !nomes.has(nome), `${onde}: nome vazio ou repetido`);
    nomes.add(nome);
    conferirPopular(popular, onde, tratados);
  }
}

async function carregarCalculadora() {
  const motor = join(raiz, "pacotes/typescript/dist/index.js");
  exigir(existsSync(motor), "motor: pacote TypeScript não compilado em pacotes/typescript/dist");
  if (!existsSync(motor)) return null;
  const { Calculadora } = await import(pathToFileURL(motor).href);
  return new Calculadora();
}

function comImpostoSeletivo({ baseCalculo, aliquotasNominais, ...item }) {
  const impostoSeletivo = { cst: "000", cClassTrib: TRIBUTACAO_INTEGRAL, baseCalculo, quantidade: "1", unidade: "UN" };
  return {
    ...item,
    impostoSeletivo,
    aliquotasNominais: { ...aliquotasNominais, impostoSeletivo: { adValorem: "10" } },
  };
}

function simularVenda(calculadora, { tipo, codigo }, classificacao) {
  const item = {
    numero: 1,
    [tipo]: codigo,
    cst: situacoes.find(({ id }) => id === classificacao.situacao).cst,
    cClassTrib: classificacao.codigo,
    baseCalculo: "1000.00",
    quantidade: "1",
    unidade: "UN",
    aliquotasNominais: { cbs: "10.4", ibsEstadual: "0.05", ibsMunicipal: "0.05" },
  };
  const calcular = (vendido) => {
    const venda = {
      id: "conferencia",
      versao: "1.0.0",
      dhFatoGerador: `${DATA}T10:00:00-03:00`,
      municipio: 4314902,
      uf: "RS",
      itens: [vendido],
    };
    return calculadora.executar("regime-geral", JSON.stringify(venda));
  };
  const resposta = calcular(item);
  if (resposta.status === 200 || !/Seletivo/.test(resposta.corpo.detail)) return resposta;
  return calcular(comImpostoSeletivo(item));
}

function exigirReducaoNoMotor(calculadora, opcao, reducao, onde) {
  const { codigo, cClassTrib } = opcao;
  const resposta = simularVenda(calculadora, opcao, classificacaoVigente(cClassTrib, CONSUMO));
  const recusa = `${onde}: motor recusou ${cClassTrib} no código ${codigo}: ${resposta.corpo?.detail}`;
  exigir(resposta.status === 200, recusa);
  if (resposta.status !== 200) return;
  const grupos = resposta.corpo.objetos[0].tribCalc.IBSCBS.gIBSCBS;
  if (reducao === ISENCAO) {
    exigir(!grupos, `${onde}: ${cClassTrib} deveria sair sem CBS e IBS`);
    return;
  }
  for (const grupo of ["gCBS", "gIBSUF", "gIBSMun"]) {
    const aplicada = grupos?.[grupo]?.gRed;
    const obtida = aplicada ? Number(aplicada.pRedAliq) : null;
    const divergencia = `${onde}: ${cClassTrib} com redução ${obtida} em ${grupo}, a lei diz ${reducao}`;
    exigir(grupos && obtida === reducao, divergencia);
  }
}

function conferirReducaoNaLei({ codigo, cClassTrib }, onde) {
  const lei = reducaoPorClassificacao[cClassTrib];
  exigir(lei, `${onde}: cClassTrib ${cClassTrib} sem redução da lei conferida`);
  if (!lei) return undefined;
  const previsto = lei.prefixos.some((prefixo) => codigo.startsWith(prefixo));
  exigir(previsto, `${onde}: a lei não dá o cClassTrib ${cClassTrib} ao código ${codigo}`);
  return lei.reducao;
}

function exigirPergunta({ codigo, cClassTrib }, onde) {
  if (cClassTrib === TRIBUTACAO_INTEGRAL) return;
  const tratamento = linguagem.tratamentos.find((candidato) => candidato.cClassTrib === cClassTrib);
  const direto = tratamento?.direto?.some((prefixo) => codigo.startsWith(prefixo));
  exigir(tratamento?.condicional === true && !direto, `${onde}: ${cClassTrib} seria aplicado sozinho em ${codigo}`);
}

function conferirReducaoDaOpcao(calculadora, opcao, onde) {
  const { tipo, codigo, cClassTrib } = opcao;
  if (!classificacaoVigente(cClassTrib, CONSUMO) || !nomenclaturas[tipo]?.codigos.has(codigo)) return;
  const reducao = cClassTrib === TRIBUTACAO_INTEGRAL ? null : conferirReducaoNaLei(opcao, onde);
  if (reducao === undefined || !calculadora) return;
  exigirReducaoNoMotor(calculadora, opcao, reducao, onde);
}

function conferirReducoesDaLei(populares, calculadora) {
  for (const { nome, tipo, codigo, cClassTrib, opcoes } of populares) {
    const onde = `popular ${nome}`;
    if (cClassTrib) conferirReducaoDaOpcao(calculadora, { tipo, codigo, cClassTrib }, onde);
    if (!opcoes?.some((opcao) => opcao.cClassTrib !== undefined)) continue;
    const ultima = opcoes.at(-1);
    const terminaNaVendaComum = ultima.rotulo === VENDA_COMUM && ultima.cClassTrib === TRIBUTACAO_INTEGRAL;
    exigir(terminaNaVendaComum, `${onde}: a última opção precisa ser "${VENDA_COMUM}"`);
    for (const opcao of opcoes) {
      if (opcao.cClassTrib === undefined) continue;
      exigirPergunta(opcao, onde);
      conferirReducaoDaOpcao(calculadora, { tipo, codigo: opcao.codigo, cClassTrib: opcao.cClassTrib }, onde);
    }
  }
}

function codigosDoPrefixo(prefixo) {
  return Object.entries(nomenclaturas).flatMap(([tipo, { codigos, tamanho }]) =>
    [...codigos]
      .filter((codigo) => codigo.length === tamanho && codigo.startsWith(prefixo))
      .map((codigo) => ({ tipo, codigo })),
  );
}

function conferirPrefixosDaLei(calculadora) {
  for (const { cClassTrib, condicional, prefixosDaLei = [] } of linguagem.tratamentos) {
    const onde = `tratamento ${cClassTrib}`;
    exigir(condicional || !prefixosDaLei.length, `${onde}: prefixosDaLei só vale para condicional`);
    for (const prefixo of prefixosDaLei) {
      const doPrefixo = codigosDoPrefixo(prefixo);
      const nomenclaturasDoPrefixo = new Set(doPrefixo.map(({ tipo }) => tipo));
      exigir(nomenclaturasDoPrefixo.size === 1, `${onde}: prefixo ${prefixo} precisa existir só em NCM ou só em NBS`);
      for (const { tipo, codigo } of doPrefixo) {
        exigirPergunta({ codigo, cClassTrib }, onde);
        conferirReducaoDaOpcao(calculadora, { tipo, codigo, cClassTrib }, onde);
      }
    }
  }
}

function conferirExemplos(exemplos, tratados) {
  exigir(exemplos.length === 3, `exemplos: ${exemplos.length} em vez de 3`);
  for (const exemplo of exemplos) {
    const onde = `exemplo ${exemplo.nome}`;
    conferirCodigo(onde, exemplo, tratados);
    const completo = exemplo.cClassTrib !== undefined && /^\d+\.\d{2}$/.test(exemplo.valor);
    exigir(completo, `${onde}: sem cClassTrib ou valor`);
    if (!exemplo.impostoSeletivo) continue;
    const doSeletivo = classificacaoVigente(exemplo.impostoSeletivo.cClassTrib, SELETIVO);
    exigir(doSeletivo, `${onde}: cClassTrib do Imposto Seletivo não vigora`);
  }
}

conferirTamanhoDosNomes(linguagem, "linguagem");
const tratados = conferirTratamentos("tratamentos", CONSUMO, "tratamento");
const tratadosDoSeletivo = conferirTratamentos("tratamentosSeletivo", SELETIVO, "tratamento seletivo");
conferirCoberturaDaBase(tratados, tratadosDoSeletivo);
const populares = linguagem.populares ?? [];
conferirPopulares(populares, tratados);
const calculadora = await carregarCalculadora();
conferirReducoesDaLei(populares, calculadora);
conferirPrefixosDaLei(calculadora);
const exemplos = linguagem.exemplos ?? [];
conferirExemplos(exemplos, tratados);

if (erros.length) {
  console.error([...new Set(erros)].join("\n"));
  console.error(`${new Set(erros).size} erro(s)`);
  process.exit(1);
}
console.log(
  `linguagem.json: ${tratados.size} tratamentos, ${tratadosDoSeletivo.size} do Imposto Seletivo, ` +
    `${populares.length} populares, ${exemplos.length} exemplos conferidos em ${DATA}`,
);
