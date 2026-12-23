# Calculadora da Reforma Tributária em uma tag

`<calculadora-reforma-tributaria>` calcula CBS, IBS e Imposto Seletivo de uma venda, no navegador de quem usa. Sem rede, sem cookie, sem armazenamento local. Projeto independente, sem vínculo com a Receita Federal.

## Por tag de script

Sirva a pasta `dist` inteira (o `index.js` carrega os pedaços de `dist/partes` por caminho relativo) e inclua:

```html
<script type="module" src="/vendor/calculadora/index.js"></script>
<calculadora-reforma-tributaria exemplos>A conta roda no navegador e precisa de JavaScript.</calculadora-reforma-tributaria>
```

Funciona com `Content-Security-Policy: default-src 'self'; style-src 'self'`. A tabela de busca de produtos fica em um pedaço separado, baixado só quando a pessoa toca no campo de busca.

## Por npm

O pacote ainda não está no npm: instale pelo endereço do arquivo `.tgz` da versão publicada.

```sh
npm install https://github.com/PedroBertoluchi/reforma-tributaria/releases/download/v2.0.0/bertoluchi-reforma-tributaria-componente-2.0.0.tgz
```

```js
import "@bertoluchi/reforma-tributaria-componente";
```

O pacote já traz o motor de cálculo: instale só este.

## Datas

A CBS, o novo IBS e o Imposto Seletivo começam na data do bloco `cobranca` dos dados, que também diz se ela é provisória ou confirmada. Entre 1º de janeiro de 2027 e a véspera, a calculadora não mostra número.

## Atributos e propriedades

| Atributo | Propriedade | Valores |
|---|---|---|
| `tema` | `tema` | `auto` (padrão), `claro`, `escuro` |
| `modo` | `modo` | `simples` (padrão), `completo` |
| `codigo` | `codigo` | NCM (8 dígitos) ou NBS (9 dígitos) inicial |
| `valor` | `valor` | texto decimal com ponto, por exemplo `1200.00` |
| `data` | `data` | `AAAA-MM-DD` |
| `cor-destaque` | `corDestaque` | cor em hexadecimal |
| `exemplos` | `exemplos` | presente: mostra os três exemplos |
| `foco-inicial` | `focoInicial` | presente: foca a busca em telas a partir de 1024 px |

## Evento `calculo`

Sobe na árvore e atravessa o Shadow DOM.

```js
document.addEventListener("calculo", ({ detail }) => {
  const { entrada, saida, resumo } = detail;
});
```

`entrada` e `saida` têm o formato da API oficial. Sem resultado em reais, as duas vêm `null` e os campos de texto de `resumo` vêm vazios (sem valor digitado, `resumo.percentual` vem preenchido). `resumo` traz `total`, `percentual`, `cbs`, `ibsEstado`, `ibsMunicipio`, `seletivo` (texto decimal) e `simulacao`.

## Estado

`estado()` devolve `{ produto, codigo, tratamento, valor, data, uf, municipio, seletivo, quantidade, cbs, ibsEstadual, ibsMunicipal }` (`produto` é o nome popular escolhido na busca, ou vazio; `seletivo`, `cbs`, `ibsEstadual` e `ibsMunicipal` são as alíquotas digitadas por quem usa, ou vazio) e `definirEstado(estado)` restaura, para o site montar um link do cálculo.

`cabeNoLink()` devolve `false` quando a tela tem itens ou opcionais que `estado()` não carrega, para o site não oferecer um link com a conta incompleta.

`ultimoCalculo()` devolve o mesmo `detail` do último evento, para quem começa a ouvir depois do primeiro cálculo.

## Aparência

A fonte é a da página: a calculadora herda `font-family` do elemento onde está.

```html
<calculadora-reforma-tributaria cor-destaque="#7a1f5c"></calculadora-reforma-tributaria>
```

`cor-destaque` colore o que a pessoa preenche, os links e o fundo do cupom do resultado. Quando a cor não tem contraste suficiente para leitura, o texto volta à cor padrão.

Elementos com `slot="acoes"` aparecem ao lado do botão de copiar:

```html
<calculadora-reforma-tributaria>
  <button slot="acoes" type="button">Pedir orçamento</button>
</calculadora-reforma-tributaria>
```

Navegadores: Chrome e Edge 123, Safari 17.5, Firefox 120 ou mais novos.
