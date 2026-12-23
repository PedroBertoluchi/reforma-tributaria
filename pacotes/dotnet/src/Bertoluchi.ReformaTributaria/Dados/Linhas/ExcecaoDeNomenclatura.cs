using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record ExcecaoDeNomenclatura : LinhaVigente
{
    public required string Vinculo { get; init; }

    public required string Codigo { get; init; }

    public static Leitor<ExcecaoDeNomenclatura> Leitor(string coluna) => cabecalho =>
    {
        var vinculo = cabecalho.Texto("vinculo");
        var codigo = cabecalho.Texto(coluna);
        var periodo = cabecalho.Periodo();
        return celulas => new ExcecaoDeNomenclatura
        {
            Vinculo = vinculo(celulas),
            Codigo = codigo(celulas),
            Periodo = periodo(celulas),
        };
    };
}
