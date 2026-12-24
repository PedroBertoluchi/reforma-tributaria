# Bertoluchi.ReformaTributaria

Cálculo de IBS, CBS e Imposto Seletivo em C# (.NET 10 ou 11), sem dependências, portado da calculadora oficial da Reforma Tributária. Os dados oficiais vão embutidos no pacote e nenhum cálculo sai da sua aplicação. Projeto independente, sem vínculo com a Receita Federal.

Tem o regime geral, a observabilidade item a item, o pedágio, as bases de cálculo, o Simples Nacional, as consultas da base e um modo compatível que recebe e devolve o mesmo JSON do serviço oficial.

## Instalar

O pacote ainda não está no nuget.org. Salve este `nuget.config` na pasta do projeto: ele busca os ids `Bertoluchi.*` no endereço do projeto e deixa o resto no nuget.org:

```xml
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <packageSources>
    <clear />
    <add key="nuget.org" value="https://api.nuget.org/v3/index.json" />
    <add key="reforma" value="https://pedrobertoluchi.github.io/reforma-tributaria/nuget/index.json" />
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
dotnet add package Bertoluchi.ReformaTributaria --version 2.0.1
```

Sem o `packageSourceMapping`, um pacote de terceiro com o mesmo id no nuget.org poderia ser restaurado no lugar deste. O `<clear />` tira as outras fontes: se o projeto usa alguma, ou já tem um `nuget.config`, junte tudo, com um mapeamento para cada fonte. Versione o `nuget.config` com o projeto. Os mesmos arquivos `.nupkg` ficam em [Releases](https://github.com/PedroBertoluchi/reforma-tributaria/releases), com a soma de verificação, para quem prefere guardar uma cópia.

## Regime geral

```csharp
using Bertoluchi.ReformaTributaria;

var calculadora = new Calculadora();
var operacao = new Operacao
{
    Id = "1",
    Versao = "1.0.0",
    DhFatoGerador = "2026-05-05T10:00:00-03:00",
    Municipio = 4314902,
    Uf = "RS",
    Itens = [new ItemDaOperacao { Numero = 1, Cst = "000", CClassTrib = "000001", BaseCalculo = 1000.00m }],
};
var roc = calculadora.Calcular(operacao);
var grupo = roc.Objetos[0].TribCalc.IBSCBS.GIBSCBS!;
Console.WriteLine($"{grupo.GCBS.VCBS} {grupo.VIBS}");
```

Saída: `9.00 1.00`

`Observar` recebe a mesma operação e calcula item a item, apontando o erro de cada um em vez de parar no primeiro:

```csharp
var observacao = calculadora.Observar(operacao);
Console.WriteLine(observacao.Objetos[0].EstadoItem);
```

Saída: `Calculado`

## Instância compartilhada

A `Calculadora` pode ser única e compartilhada por todas as threads, então no ASP.NET registre uma só, com `builder.Services.AddSingleton(new Calculadora())`.

## Erros

Entrada ou regra recusada vira `ErroDeCalculo`, com `Status`, `Titulo`, `Codigo` (vazio quando o oficial não tem) e `Message`. Nas recusas da observabilidade e do Simples Nacional, `Erros` traz as violações.

```csharp
try
{
    calculadora.Calcular(operacao with { Uf = "SP" });
}
catch (ErroDeCalculo erro)
{
    Console.WriteLine($"{erro.Status} {erro.Titulo}: {erro.Message}");
}
```

Saída: `422 Município não pertencente à UF: Município de código 4314902 não pertence à UF de sigla SP`

## Pedágio

```csharp
var pedagio = calculadora.CalcularPedagio(new OperacaoDePedagio
{
    DataHoraEmissao = "2026-05-05T10:00:00-03:00",
    CodigoMunicipioOrigem = 4314902,
    UfMunicipioOrigem = "RS",
    Cst = "000",
    CClassTrib = "000001",
    BaseCalculo = 100.00m,
    Trechos = [new TrechoDePedagio { Numero = 1, Municipio = 4314902, Uf = "RS", Extensao = 10 }],
});
Console.WriteLine(pedagio.Total.CbsTotal.ValorTributo);
```

Saída: `0.90`

## Base de cálculo

`CalcularBase` escolhe a rota pelo tipo da entrada: `EntradaBaseUnificada`, `EntradaBaseNfse`, `EntradaBaseCbsIbsMercadorias` ou `EntradaBaseSeletivoMercadorias`.

```csharp
var bases = calculadora.CalcularBase(new EntradaBaseUnificada
{
    AnoFatoGerador = 2026,
    TipoDocumento = 55,
    Natureza = "BEM",
    VProd = 1000.00m,
    VFrete = 10.00m,
    VPIS = 9.25m,
    VCOFINS = 46.25m,
});
Console.WriteLine(bases.BaseRG);
```

Saída: `954.50`

## Simples Nacional

```csharp
var simples = calculadora.CalcularSimplesNacional(new OperacaoDoSimples
{
    Id = "1",
    Versao = "2.0.0",
    Data = "2027-03-15",
    TpDoc = 55,
    CRT = 1,
    Itens =
    [
        new ItemDoSimples
        {
            Numero = 1,
            CAtivSN = "01",
            CClassTrib = "000001",
            BaseCalculo = 1000.00m,
            PIBSSN = 1.25m,
            PCBSSN = 2.75m,
            ValorImpostoSeletivo = 0.00m,
            Ncm = "22030000",
        },
    ],
});
var tributos = simples.Objetos[0].TribCalc!;
Console.WriteLine($"{tributos.VCBSSN} {tributos.VIBSSN}");
```

Saída: `27.50 12.50`

Com `Apuracao.NaoAssistida` no segundo parâmetro, as alíquotas efetivas vêm em `AliquotasEfetivas`.

## Consultas

```csharp
var dia = new DateOnly(2026, 5, 5);
foreach (var aliquota in calculadora.AliquotasVigentes(dia, "RS", 4314902))
{
    Console.WriteLine($"{aliquota.Tributo} {aliquota.Valor} {aliquota.Origem}");
}
```

Saída:

```
Cbs 0.90 Oficial
IbsUf 0.10 Oficial
IbsMun 0.00 Oficial
```

```csharp
var municipios = calculadora.Municipios("RS");
var classificacoes = calculadora.Classificacoes(dia);
var itens = calculadora.BuscarNcm("cerveja", dia);
var tratamentos = calculadora.TratamentosDoItem("22030000", dia);
var versao = Calculadora.VersaoEmbutida;
```

Há também `Situacoes`, `BuscarNbs` e `LocalMudaValor`. `Calculadora.VersaoEmbutida` informa o motor do regime geral, o do Simples Nacional e a base embutidos no pacote; um nucleo.json próprio não muda esse valor.

`Cobranca` diz quando a cobrança começa, se a data ainda é provisória e a fonte. `Seletivo(codigo, data)` devolve uma `AliquotaDoSeletivo` com variantes, condição e fonte, um `SemPercentualFixo` quando a lei não fixa um percentual, ou nulo quando não há Seletivo para o código na data.

```csharp
var cobranca = calculadora.Cobranca;
var ate = new DateOnly(2027, 12, 15);
Console.WriteLine(cobranca.Inicio <= ate);

if (calculadora.Seletivo("2203.00.00", ate) is AliquotaDoSeletivo cerveja)
{
    Console.WriteLine(cerveja.AdValorem);
}
```

Saída:

```
True
4.2
```

## Modo compatível

`Executar(rota, corpoJson)` devolve o mesmo status e o mesmo corpo do serviço oficial. `Calculadora.Rotas` lista as rotas aceitas; outra devolve status 404 com o corpo no mesmo formato dos demais erros.

```csharp
var resposta = new Calculadora().Executar(
    "/api/calculadora/base-calculo/base-calculo-unificada",
    """{"anoFatoGerador":2026,"tipoDocumento":55,"natureza":"BEM","vProd":1000.0,"vFrete":10.0,"vDesc":0.0,"vPIS":9.25,"vCOFINS":46.25}""");
Console.WriteLine(resposta.Corpo);
```

Saída: `{"avisos":[],"baseIS":954.50,"baseRG":954.50,"baseSN":1010.00}`

As diferenças em relação ao serviço oficial estão em [divergencias.md](https://github.com/PedroBertoluchi/reforma-tributaria/blob/main/docs/divergencias.md).

## Números

Os cálculos usam `DecimalExato`, decimal de precisão arbitrária com arredondamento HALF_EVEN. Nas entradas tipadas, `decimal` e inteiros convertem sozinhos; `double` não é aceito. Códigos com zero à esquerda (NCM, NBS, CST, cClassTrib, cAtivSN) são texto. Nas saídas, valores e percentuais são `DecimalExato` com as casas do serviço oficial, e `TextoSimples()` devolve o mesmo texto do JSON oficial. Na volta, a conversão é explícita, por `ParaDecimal()` ou `(decimal)`, e gera `OverflowException` quando o número não cabe sem perder casas. A escala vai de -10000 a 10000; fora disso, o construtor, a multiplicação, a divisão e os métodos que mudam as casas lançam `ArgumentOutOfRangeException`. A igualdade e a ordem comparam o valor, e `ToString()` preserva as casas.

```csharp
var exato = DecimalExato.Ler("954.50");
Console.WriteLine($"{exato} {exato == 954.5m}");
decimal valor = exato.ParaDecimal();
```

Saída: `954.50 True`

## Atualizar a base sem trocar de versão

`new Calculadora(nucleoJson)` recebe o texto de um `nucleo.json` e passa a usar essas tabelas no lugar das embutidas, inclusive alíquotas próprias de UF e município. A construção lança `ErroDeCalculo` quando falta tabela ou coluna, há linha incompleta, valor de tipo errado ou data que não seja AAAA-MM-DD, ou `erros` repete uma mensagem ou não traz as exceções e os problemas da base embutida.

## Limites

Corpo de até 4 MiB em UTF-8 e profundidade de até 32 níveis no JSON.

Até 2000 itens por operação (regime geral e Simples Nacional), 2000 trechos no pedágio e 2000 documentos na base de NFS-e. Alguns documentos do Simples Nacional admitem menos itens.
