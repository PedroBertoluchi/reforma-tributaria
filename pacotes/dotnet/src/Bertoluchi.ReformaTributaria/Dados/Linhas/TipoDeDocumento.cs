using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record TipoDeDocumento : LinhaVigente
{
    public required string Id { get; init; }

    public required string Tipo { get; init; }

    public required string Sigla { get; init; }

    public required bool PossuiTratamento { get; init; }

    public required bool PermiteNcmZero { get; init; }

    public static Func<JsonElement[], TipoDeDocumento> Leitor(Cabecalho cabecalho)
    {
        var id = cabecalho.Texto("id");
        var tipo = cabecalho.Texto("tipo");
        var sigla = cabecalho.Texto("sigla");
        var possuiTratamento = cabecalho.Logico("possuiTratamento");
        var permiteNcmZero = cabecalho.Logico("permiteNcmZero");
        var periodo = cabecalho.Periodo();
        return celulas => new TipoDeDocumento
        {
            Id = id(celulas),
            Tipo = tipo(celulas),
            Sigla = sigla(celulas),
            PossuiTratamento = possuiTratamento(celulas),
            PermiteNcmZero = permiteNcmZero(celulas),
            Periodo = periodo(celulas),
        };
    }
}
