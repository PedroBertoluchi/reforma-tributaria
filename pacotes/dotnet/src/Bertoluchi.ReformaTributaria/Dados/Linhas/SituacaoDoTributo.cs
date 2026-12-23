using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record SituacaoDoTributo : LinhaVigente
{
    public required string Tributo { get; init; }

    public required string Situacao { get; init; }

    public static Func<JsonElement[], SituacaoDoTributo> Leitor(Cabecalho cabecalho)
    {
        var tributo = cabecalho.Texto("tributo");
        var situacao = cabecalho.Texto("situacao");
        var periodo = cabecalho.Periodo();
        return celulas => new SituacaoDoTributo
        {
            Tributo = tributo(celulas),
            Situacao = situacao(celulas),
            Periodo = periodo(celulas),
        };
    }
}
