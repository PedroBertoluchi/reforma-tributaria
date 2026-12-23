using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record CodigoDeNomenclatura : LinhaVigente
{
    public required string Codigo { get; init; }

    public static Func<JsonElement[], CodigoDeNomenclatura> Leitor(Cabecalho cabecalho)
    {
        var codigo = cabecalho.Texto("codigo");
        var periodo = cabecalho.Periodo();
        return celulas => new CodigoDeNomenclatura
        {
            Codigo = codigo(celulas),
            Periodo = periodo(celulas),
        };
    }
}
