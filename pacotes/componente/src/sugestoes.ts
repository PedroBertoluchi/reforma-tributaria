import { limparDescricao, normalizar } from "./logica.js";
import type { Popular, Tipo } from "./motor.js";

export interface Sugestao {
  nome: string;
  caminho: string;
  tipo: Tipo;
  codigo: string;
  opcoes?: Popular["opcoes"];
}

export interface Achado {
  codigo: string;
  descricao: string;
  caminho: string[];
}

const EXEMPLOS_POR_TRATAMENTO: Record<string, string> = {
  "000001": "uma venda do dia a dia, sem nenhum caso especial.",
  "000002": "o pedágio pago na praça da rodovia.",
  "000003": "carro de fábrica instalada com incentivo para a região.",
  "000004": "carro de fábrica com incentivo federal antigo.",
  "000005": "etanol comprado para a mistura e vendido como combustível.",
  "000006": "quem cobra pelo próprio trabalho, sem ter empresa.",
  "011002": "a mensalidade do convênio médico.",
  "200001": "o frete da carga que vai para a zona de exportação.",
  "200002": "o caminhoneiro autônomo comprando o próprio caminhão.",
  "200003": "o pacote de feijão do mercado.",
  "200004": "um aparelho médico que está na lista da lei.",
  "200005": "o hospital público comprando um aparelho médico.",
  "200006": "um item liberado por ato oficial durante uma epidemia.",
  "200007": "um item da lista que ajuda a pessoa com deficiência.",
  "200008": "a prefeitura comprando um item de acessibilidade.",
  "200009": "um remédio para diabetes que está na lista.",
  "200010": "a secretaria de saúde comprando remédio para o posto.",
  "200011": "o hospital do SUS comprando fórmula para pacientes.",
  "200013": "o pacote de absorvente da farmácia.",
  "200014": "banana, alface e uma dúzia de ovos na feira.",
  "200015": "o carro novo do taxista.",
  "200026": "o aluguel em um prédio recuperado por projeto da cidade.",
  "200027": "a empresa do regime regular que aluga uma sala.",
  "200028": "a mensalidade da escola ou da faculdade.",
  "200029": "uma consulta, um exame ou uma internação.",
  "200030": "um aparelho da loja de produtos hospitalares.",
  "200031": "um equipamento que ajuda no dia a dia de quem tem deficiência.",
  "200032": "o remédio comum da farmácia ou o manipulado.",
  "200033": "a dieta por sonda ou a fórmula especial.",
  "200034": "um pote de mel.",
  "200035": "sabonete, pasta de dente, papel higiênico ou fralda.",
  "200036": "o peixe fresco vendido sem preparo.",
  "200038": "adubo ou ração vendidos para o produtor.",
  "200039": "o ingresso de um show ou de uma peça nacional.",
  "200041": "a mensalidade da escolinha de futebol ou de natação.",
  "200043": "um equipamento de segurança comprado pelo governo.",
  "200044": "um serviço de proteção de sistemas de uma empresa com sócio brasileiro.",
  "200046": "a mão de obra de uma reforma feita por uma construtora.",
  "200047": "o almoço no restaurante ou o lanche na lanchonete.",
  "200048": "a diária de um hotel ou de uma pousada.",
  "200049": "a passagem de ônibus de uma cidade para outra.",
  "200050": "o voo para uma cidade pequena ou da Amazônia.",
  "200052": "o serviço de um advogado, contador ou veterinário.",
  "400001": "o ônibus ou o metrô dentro da cidade.",
  "515001": "o insumo vendido a uma fazenda do regime regular.",
};

const EXEMPLOS_POR_ROTULO: Record<string, string> = {
  "Pão francês": "o pãozinho da padaria.",
  "Pão de forma": "o pão fatiado no saco.",
  "Tilápia": "o filé fresco da peixaria.",
  "Mozarela": "o queijo da pizza.",
  "Prato, coalho ou parmesão": "o queijo do sanduíche, do espeto ou o ralado.",
  "Gorgonzola e outros de mofo azul": "o queijo com veios azulados.",
  "Cerveja com álcool": "lata de pilsen, chope ou long neck.",
  "Cerveja sem álcool": "a garrafa com 0,0% no rótulo.",
  "Academia ou profissional de educação física fiscalizado pelo conselho": "a mensalidade da academia ou o personal trainer.",
};

export function exemploDaVenda(cClassTrib: string | undefined, rotulo: string): string {
  const exemplo = EXEMPLOS_POR_ROTULO[rotulo] ?? EXEMPLOS_POR_TRATAMENTO[cClassTrib ?? ""];
  return exemplo ? "Ex.: " + exemplo : "";
}

export function populares(lista: Popular[], consulta: string): Sugestao[] {
  const c = normalizar(consulta);
  if (c.length < 2) return [];
  return lista
    .map((p) => {
      const nomes = [p.nome, ...p.termos].map(normalizar);
      const nota = nomes[0] === c ? 0 : nomes[0]!.startsWith(c) ? 1 : nomes.some((n) => n === c) ? 2 : nomes.some((n) => (" " + n).includes(" " + c)) ? 3 : 9;
      return { p, nota };
    })
    .filter((x) => x.nota < 9)
    .sort((a, b) => a.nota - b.nota)
    .map(({ p }) => ({ nome: p.nome, caminho: p.opcoes ? "Tem mais de um tipo" : "Nome popular", tipo: p.tipo as Tipo, codigo: p.codigo ?? "", ...(p.opcoes ? { opcoes: p.opcoes } : {}) }));
}

export function doCatalogo(achados: { ncm: Achado[]; nbs: Achado[] }, consulta: string): Sugestao[] {
  const termos = normalizar(consulta).split(/\s+/);
  return (["ncm", "nbs"] as const)
    .flatMap((tipo) =>
      achados[tipo].map((a) => {
        const caminho = a.caminho.map(limparDescricao);
        const folha = caminho[caminho.length - 1] ?? limparDescricao(a.descricao);
        const n = " " + normalizar(folha);
        const nota = (termos.every((t) => n.includes(" " + t)) ? 0 : termos.some((t) => n.includes(t)) ? 1 : 2) * 100 + caminho.length;
        const pai = caminho[caminho.length - 2];
        const nome = /^(outr[oa]s?|demais)\b/i.test(folha) && pai ? folha + " (" + pai + ")" : folha;
        return { nota, s: { nome, caminho: caminho.slice(0, -1).slice(-2).join(" > "), tipo, codigo: a.codigo } };
      }),
    )
    .sort((a, b) => a.nota - b.nota)
    .map((x) => x.s);
}

export function juntar(nossos: Sugestao[], outros: Sugestao[], limite = 7): Sugestao[] {
  const vistos = new Set(nossos.map((s) => s.codigo).filter(Boolean));
  return [...nossos, ...outros.filter((s) => !vistos.has(s.codigo))].slice(0, limite);
}
