# @bertoluchi/reforma-tributaria-react

Calculadora da CBS, do IBS e do Imposto Seletivo como componente React (18 ou mais novo). Os cálculos acontecem no navegador de quem usa. Projeto independente, sem vínculo com a Receita Federal.

## Instalar

O pacote ainda não está no npm: instale pelo endereço do arquivo `.tgz` da versão publicada.

```sh
npm install https://github.com/PedroBertoluchi/reforma-tributaria/releases/download/v2.0.0/bertoluchi-reforma-tributaria-react-2.0.0.tgz
```

O pacote já traz o motor e a tag, com os tipos. O `react` (18 ou mais novo) é o do seu projeto.

## Usar

```tsx
import { Calculadora } from "@bertoluchi/reforma-tributaria-react";

export default function Pagina() {
  return <Calculadora tema="auto" aoCalcular={({ resumo }) => console.log(resumo.total)} />;
}
```

Funciona com renderização no servidor: os arquivos já declaram `"use client"` e a tag só é registrada no navegador. Para passar `aoCalcular` no Next, o componente que usa a calculadora também precisa ser de cliente.

## Propriedades

| Propriedade | Valor |
|---|---|
| `tema` | `auto`, `claro` ou `escuro` |
| `modo` | `simples` ou `completo` |
| `codigo` | NCM ou NBS inicial |
| `valor` | decimal com ponto, como `"100.00"` |
| `data` | `AAAA-MM-DD` |
| `corDestaque` | cor em hexadecimal |
| `exemplos` | mostra os exemplos prontos |
| `aoCalcular` | recebe `{ entrada, saida, resumo }` em texto decimal |
| `className`, `style` | aplicados na tag |

## Só o cálculo

`useCalculadora()` carrega o motor sob demanda e devolve a `Calculadora` do motor, a mesma do pacote `@bertoluchi/reforma-tributaria`, ou `null` enquanto carrega.
