using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record AliquotaDaBase : LinhaVigente
{
    public required string Id { get; init; }

    public required string Tributo { get; init; }

    public string? Classificacao { get; init; }

    public required DecimalExato? Valor { get; init; }

    public static Func<JsonElement[], AliquotaDaBase> Leitor(Cabecalho cabecalho)
    {
        var id = cabecalho.Texto("id");
        var tributo = cabecalho.Texto("tributo");
        var valor = cabecalho.NumeroOpcional("valor");
        var periodo = cabecalho.Periodo();
        return celulas => new AliquotaDaBase
        {
            Id = id(celulas),
            Tributo = tributo(celulas),
            Valor = valor(celulas),
            Periodo = periodo(celulas),
        };
    }

    public static Func<JsonElement[], AliquotaDaBase> LeitorPorClassificacao(Cabecalho cabecalho)
    {
        var aliquota = Leitor(cabecalho);
        var classificacao = cabecalho.TextoOpcional("classificacao");
        return celulas => aliquota(celulas) with { Classificacao = classificacao(celulas) };
    }
}
