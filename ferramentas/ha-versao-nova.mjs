import { lerJson } from "./arquivos.mjs";
import { executar } from "./processo.mjs";

function commitPublicado(url) {
  const [commit] = executar("git", ["ls-remote", url, "HEAD"]).split(/\s/);
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`resposta inesperada de ${url}`);
  return commit;
}

const { repositorios } = lerJson("dados/versao.json");
const atualizados = repositorios.filter(({ url, commit }) => {
  const publicado = commitPublicado(url);
  console.error(`${url} publicado ${publicado} nosso ${commit}`);
  return publicado !== commit;
});
console.log(`mudou=${atualizados.length ? "sim" : "nao"}`);
