import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { gravar } from "./arquivos.mjs";

const repositorio = "PedroBertoluchi/reforma-tributaria";
const endereco = "https://pedrobertoluchi.github.io/reforma-tributaria/nuget/";
const padraoDoPacote = /^(Bertoluchi\.ReformaTributaria(?:\.Blazor)?)\.(\d+\.\d+\.\d+)\.nupkg$/;
const autorizacao = process.env.GH_TOKEN ? { authorization: `Bearer ${process.env.GH_TOKEN}` } : {};
const PUBLICACOES_POR_PAGINA = 100;

const [destino] = process.argv.slice(2);
if (!destino) throw new Error("informe a pasta de destino");

async function buscar(url, headers = {}) {
  const resposta = await fetch(url, { headers });
  if (!resposta.ok) throw new Error(`${resposta.status} em ${url}`);
  return resposta;
}

async function listarPublicacoes() {
  const releases = `https://api.github.com/repos/${repositorio}/releases?per_page=${PUBLICACOES_POR_PAGINA}`;
  const publicacoes = [];
  for (let pagina = 1; ; pagina++) {
    const lote = await (await buscar(`${releases}&page=${pagina}`, autorizacao)).json();
    publicacoes.push(...lote.filter((publicacao) => !publicacao.draft));
    if (lote.length < PUBLICACOES_POR_PAGINA) return publicacoes;
  }
}

async function baixarConferido({ name, browser_download_url: url }, somas, etiqueta) {
  const conteudo = Buffer.from(await (await buscar(url)).arrayBuffer());
  const esperada = `${createHash("sha256").update(conteudo).digest("hex")} ${name}`;
  const publicada = somas.split("\n").some((linha) => linha.trim().split(/\s+/).join(" ") === esperada);
  if (!publicada) throw new Error(`${name} de ${etiqueta}: soma diferente da publicada`);
  return conteudo;
}

async function publicarPacote(pacote, somas, etiqueta) {
  const [, nome, versao] = pacote.name.match(padraoDoPacote);
  const conteudo = await baixarConferido(pacote, somas, etiqueta);
  const id = nome.toLowerCase();
  const pasta = join(destino, id, versao);
  const arquivo = join(pasta, `${id}.${versao}.nupkg`);
  gravar(arquivo, conteudo);
  gravar(join(pasta, `${id}.nuspec`), execFileSync("unzip", ["-p", arquivo, "*.nuspec"]));
  return { id, versao };
}

async function publicarPacotes(publicacoes) {
  const versoesPorId = new Map();
  for (const { tag_name: etiqueta, assets } of publicacoes) {
    const pacotes = assets.filter((anexo) => padraoDoPacote.test(anexo.name));
    if (!pacotes.length) continue;
    const listaDeSomas = assets.find((anexo) => anexo.name === "SOMAS.txt");
    const somas = await (await buscar(listaDeSomas.browser_download_url)).text();
    for (const pacote of pacotes) {
      const { id, versao } = await publicarPacote(pacote, somas, etiqueta);
      versoesPorId.set(id, [...(versoesPorId.get(id) ?? []), versao]);
    }
  }
  return versoesPorId;
}

function gravarIndices(versoesPorId) {
  for (const [id, versoes] of versoesPorId) {
    versoes.sort((uma, outra) => uma.localeCompare(outra, "en", { numeric: true }));
    gravar(join(destino, id, "index.json"), JSON.stringify({ versions: versoes }));
  }
  const servico = { "@id": endereco, "@type": "PackageBaseAddress/3.0.0" };
  gravar(join(destino, "index.json"), JSON.stringify({ version: "3.0.0", resources: [servico] }));
}

const versoesPorId = await publicarPacotes(await listarPublicacoes());
gravarIndices(versoesPorId);
console.log([...versoesPorId].map(([id, versoes]) => `${id}: ${versoes.join(", ")}`).join("\n"));
