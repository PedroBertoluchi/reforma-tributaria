using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record TributoDaBase : LinhaVigente
{
    public required string Id { get; init; }

    public static Func<JsonElement[], TributoDaBase> Leitor(Cabecalho cabecalho)
    {
        var id = cabecalho.Texto("id");
        var periodo = cabecalho.Periodo();
        return celulas => new TributoDaBase
        {
            Id = id(celulas),
            Periodo = periodo(celulas),
        };
    }
}
