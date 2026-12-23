using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record SituacaoIssParaAliquota : LinhaVigente
{
    public required int Id { get; init; }

    public required string Campo { get; init; }

    public required int Valor { get; init; }

    public required string Regra { get; init; }

    public required string TipoDeAliquota { get; init; }

    public required int Ordem { get; init; }

    public static Func<JsonElement[], SituacaoIssParaAliquota> Leitor(Cabecalho cabecalho)
    {
        var id = cabecalho.Inteiro("id");
        var campo = cabecalho.Texto("campo");
        var valor = cabecalho.Inteiro("valor");
        var regra = cabecalho.Texto("regra");
        var tipoDeAliquota = cabecalho.Texto("tipoAliquota");
        var ordem = cabecalho.Inteiro("ordem");
        var periodo = cabecalho.Periodo();
        return celulas => new SituacaoIssParaAliquota
        {
            Id = id(celulas),
            Campo = campo(celulas),
            Valor = valor(celulas),
            Regra = regra(celulas),
            TipoDeAliquota = tipoDeAliquota(celulas),
            Ordem = ordem(celulas),
            Periodo = periodo(celulas),
        };
    }
}
