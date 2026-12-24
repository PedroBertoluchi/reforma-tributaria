# Bertoluchi.ReformaTributaria.Blazor

Calculadora da CBS, do IBS e do Imposto Seletivo como componente Blazor (.NET 10 ou 11). Os cálculos acontecem no navegador de quem usa. Projeto independente, sem vínculo com a Receita Federal.

## Instalar

```sh
dotnet add package Bertoluchi.ReformaTributaria.Blazor
```

Os arquivos `.nupkg` de cada versão também ficam em [Releases](https://github.com/PedroBertoluchi/reforma-tributaria/releases), com a soma de verificação.

## Usar

```razor
@using Bertoluchi.ReformaTributaria.Blazor

<CalculadoraDaReforma Tema="TemaDaCalculadora.Auto" AoCalcular="Registrar" />

@code {
    private void Registrar(CalculoRealizado calculo) => Console.WriteLine(calculo.Resumo.Total);
}
```

## Onde funciona

| Renderização | Tela | `AoCalcular` |
|---|---|---|
| Server, WebAssembly, Auto | sim | sim |
| Estática em Blazor Web App (com `blazor.web.js`) | sim | não |

Em página estática sem `blazor.web.js`, inclua o módulo à mão:

```html
<script type="module" src="_content/Bertoluchi.ReformaTributaria.Blazor/calculadora-reforma-tributaria.js"></script>
```

## Parâmetros

| Parâmetro | Tipo |
|---|---|
| `Tema` | `TemaDaCalculadora`: `Auto` (padrão), `Claro` ou `Escuro` |
| `Modo` | `ModoDaCalculadora?`: `Simples` ou `Completo` |
| `Codigo` | NCM ou NBS inicial |
| `Valor` | `decimal?` |
| `Data` | `DateOnly?` |
| `CorDestaque` | cor em hexadecimal |
| `Exemplos` | mostra os exemplos prontos |
| `AoCalcular` | `CalculoRealizado` com `Entrada`, `Saida` e `Resumo` |

O detalhe que vem do navegador é limitado a 30 mil bytes em UTF-8. Acima disso só o `Resumo` chega, com `Entrada` e `Saida` vazias.
