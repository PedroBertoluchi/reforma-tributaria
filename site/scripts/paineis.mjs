import { escapar } from "./html.mjs";

const REPOSITORIO = "https://github.com/PedroBertoluchi/reforma-tributaria/blob/main/";
const COMANDO_NUGET = "dotnet add package";

export const htmlDasAbas = (exemplos) =>
  exemplos
    .map(({ id, nome }, posicao) => {
      const marcada = posicao === 0;
      const identificacao = `id="aba-${id}" aria-controls="painel-${id}" aria-selected="${marcada}"`;
      return `<button type="button" role="tab" ${identificacao} tabindex="${marcada ? 0 : -1}">${nome}</button>`;
    })
    .join("");

function blocoDeCodigo({ id, titulo, objeto, nome, linguagem, conteudo, dobra = false, atributos = "" }) {
  const paraLeitorDeTela = `<span class="so-leitor"> ${objeto} de ${nome}</span>`;
  const botao = `<button type="button" data-copiar="${id}">Copiar${paraLeitorDeTela}</button>`;
  const regiao = `tabindex="0" role="region" aria-label="${titulo} ${nome}"`;
  const rolagem = dobra ? ' class="dobra"' : " data-rola-de-lado";
  const codigo = `<code id="${id}" data-linguagem="${linguagem}"${atributos}>${conteudo}</code>`;
  return `<div class="bloco">
  <div class="bloco-topo"><h3>${titulo}</h3>${botao}</div>
  <pre ${regiao}${rolagem}>${codigo}</pre>
</div>`;
}

function blocoDoNuget({ id, nome }, nugetConfig, realcar) {
  const explicacao =
    "Salve este nuget.config na pasta do projeto. Ele busca os pacotes Bertoluchi.* neste endereço " +
    "e o resto no nuget.org. Se o projeto já tem um, junte os dois.";
  const bloco = blocoDeCodigo({
    id: "configurar-" + id,
    titulo: "nuget.config",
    objeto: "o nuget.config",
    nome,
    linguagem: "xml",
    conteudo: realcar(nugetConfig, "xml"),
  });
  return `<p class="explicacao">${explicacao}</p>\n${bloco}`;
}

const tabelaDeMetodos = (metodos) =>
  `<table class="metodos"><caption>O que o motor calcula</caption><tbody>${metodos
    .map(({ calculo, metodo }) => `<tr><th scope="row">${calculo}</th><td><code>${metodo}</code></td></tr>`)
    .join("")}</tbody></table>`;

function passos(exemplo, nugetConfig, realcar) {
  const { id, nome, atributos, instalar, usar } = exemplo;
  return [
    instalar.startsWith(COMANDO_NUGET) ? blocoDoNuget(exemplo, nugetConfig, realcar) : "",
    blocoDeCodigo({
      id: "instalar-" + id,
      titulo: "Instalar",
      objeto: "o comando de instalação",
      nome,
      linguagem: "comando",
      conteudo: realcar(instalar, "comando"),
      dobra: true,
    }),
    blocoDeCodigo({
      id: "usar-" + id,
      titulo: "Usar",
      objeto: "o código",
      nome,
      linguagem: id,
      conteudo: realcar(usar, id),
      atributos: atributos ? ` data-atributos="${atributos}" data-modelo="${escapar(usar)}"` : "",
    }),
  ]
    .filter(Boolean)
    .join("\n");
}

function painel(exemplo, posicao, nugetConfig, realcar) {
  const { id, nome, requisito, atributos, metodos, documentacao } = exemplo;
  const partes = [
    `<div class="requisito"><p class="rotulo">Requisito</p><p>${requisito}</p></div>`,
    `<div class="passos">\n${passos(exemplo, nugetConfig, realcar)}\n</div>`,
    metodos.length > 0 ? tabelaDeMetodos(metodos) : "",
    `<p class="documentacao"><a href="${REPOSITORIO}${documentacao}">Documentação de ${nome}</a></p>`,
  ];
  const identificacao = `role="tabpanel" id="painel-${id}" aria-labelledby="aba-${id}"`;
  const comTela = atributos ? " data-com-tela" : "";
  const oculto = posicao === 0 ? "" : " hidden";
  return `<div class="painel" ${identificacao}${comTela}${oculto}>
${partes.filter(Boolean).join("\n")}
</div>`;
}

export const htmlDosPaineis = (exemplos, nugetConfig, realcar) =>
  exemplos.map((exemplo, posicao) => painel(exemplo, posicao, nugetConfig, realcar)).join("\n");
