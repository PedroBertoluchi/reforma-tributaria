using System.Globalization;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record MunicipioDaBase
{
    public required string Codigo { get; init; }

    public required string Uf { get; init; }

    public static Func<JsonElement[], MunicipioDaBase> Leitor(Cabecalho cabecalho)
    {
        var codigo = cabecalho.Inteiro("codigo");
        var uf = cabecalho.Texto("uf");
        return celulas => new MunicipioDaBase
        {
            Codigo = codigo(celulas).ToString(CultureInfo.InvariantCulture),
            Uf = uf(celulas),
        };
    }
}
