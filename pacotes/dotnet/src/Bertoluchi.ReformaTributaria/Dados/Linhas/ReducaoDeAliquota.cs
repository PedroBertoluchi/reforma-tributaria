using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record ReducaoDeAliquota : LinhaVigente
{
    public required string Classificacao { get; init; }

    public required string Tributo { get; init; }

    public required DecimalExato Valor { get; init; }

    public static Func<JsonElement[], ReducaoDeAliquota> Leitor(Cabecalho cabecalho)
    {
        var classificacao = cabecalho.Texto("classificacao");
        var tributo = cabecalho.Texto("tributo");
        var valor = cabecalho.Numero("valor");
        var periodo = cabecalho.Periodo();
        return celulas => new ReducaoDeAliquota
        {
            Classificacao = classificacao(celulas),
            Tributo = tributo(celulas),
            Valor = valor(celulas),
            Periodo = periodo(celulas),
        };
    }
}
