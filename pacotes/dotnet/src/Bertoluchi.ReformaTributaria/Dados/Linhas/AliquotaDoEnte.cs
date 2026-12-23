using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record AliquotaDoEnte : LinhaVigente
{
    public required string Referencia { get; init; }

    public required string? Uf { get; init; }

    public required string? Municipio { get; init; }

    public required string? FormaDeAplicacao { get; init; }

    public required DecimalExato? Valor { get; init; }

    public static Func<JsonElement[], AliquotaDoEnte> Leitor(Cabecalho cabecalho)
    {
        var referencia = cabecalho.Texto("referencia");
        var uf = cabecalho.TextoOpcional("uf");
        var municipio = cabecalho.TextoOpcional("municipio");
        var formaDeAplicacao = cabecalho.TextoOpcional("formaAplicacao");
        var valor = cabecalho.NumeroOpcional("valor");
        var periodo = cabecalho.Periodo();
        return celulas => new AliquotaDoEnte
        {
            Referencia = referencia(celulas),
            Uf = uf(celulas),
            Municipio = municipio(celulas),
            FormaDeAplicacao = formaDeAplicacao(celulas),
            Valor = valor(celulas),
            Periodo = periodo(celulas),
        };
    }
}
