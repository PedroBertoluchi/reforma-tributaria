using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record UnidadeDaFederacao
{
    public required string Codigo { get; init; }

    public required string Sigla { get; init; }

    public static Func<JsonElement[], UnidadeDaFederacao> Leitor(Cabecalho cabecalho)
    {
        var codigo = cabecalho.Texto("codigo");
        var sigla = cabecalho.Texto("sigla");
        return celulas => new UnidadeDaFederacao
        {
            Codigo = codigo(celulas),
            Sigla = sigla(celulas),
        };
    }
}
