# Bertoluchi.ReformaTributaria.Blazor

Calculadora da CBS, do IBS e do Imposto Seletivo como componente Blazor (.NET 10). Os cálculos acontecem no navegador de quem usa. Projeto independente, sem vínculo com a Receita Federal.

## Instalar

Baixe o arquivo `Bertoluchi.ReformaTributaria.Blazor.1.0.0.nupkg` da página de [Releases](https://github.com/PedroBertoluchi/reforma-tributaria/releases) para a pasta `pacotes` do projeto e salve ao lado dela este `nuget.config`, que prende os ids `Bertoluchi.*` à pasta local e deixa o resto no nuget.org:

```xml
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <packageSources>
    <clear />
    <add key="nuget.org" value="https://api.nuget.org/v3/index.json" />
    <add key="reforma" value="./pacotes" />
  </packageSources>
  <packageSourceMapping>
    <packageSource key="nuget.org">
      <package pattern="*" />
    </packageSource>
    <packageSource key="reforma">
      <package pattern="Bertoluchi.*" />
    </packageSource>
  </packageSourceMapping>
</configuration>
```

```sh
dotnet add package Bertoluchi.ReformaTributaria.Blazor --version 1.0.0
```

Sem o `packageSourceMapping`, um pacote de terceiro com o mesmo id no nuget.org poderia ser restaurado no lugar deste. O `<clear />` tira as outras fontes: se o projeto usa alguma, ou já tem um `nuget.config`, junte tudo, com um mapeamento para cada fonte. Versione o `nuget.config` e a pasta `pacotes` para outras máquinas restaurarem o projeto.

## Usar

```razor
@using Bertoluchi.ReformaTributaria.Blazor

<Calculadora Tema="auto" AoCalcular="Registrar" />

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
| `Tema` | `"auto"` (padrão), `"claro"` ou `"escuro"` |
| `Modo` | `"simples"` ou `"completo"` |
| `Codigo` | NCM ou NBS inicial |
| `Valor` | `decimal?` |
| `Data` | `DateOnly?` |
| `CorDestaque` | cor em hexadecimal |
| `Exemplos` | mostra os exemplos prontos |
| `AoCalcular` | `CalculoRealizado` com `Entrada`, `Saida` e `Resumo` |

O detalhe que vem do navegador é limitado a 30 mil caracteres. Acima disso só o `Resumo` chega, com `Entrada` e `Saida` vazias.
