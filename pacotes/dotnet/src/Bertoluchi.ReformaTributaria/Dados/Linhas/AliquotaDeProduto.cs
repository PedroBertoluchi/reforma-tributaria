using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record AliquotaDeProduto : LinhaVigente
{
    public required string Id { get; init; }

    public required string Codigo { get; init; }

    public required string Aliquota { get; init; }

    public static Leitor<AliquotaDeProduto> Leitor(string coluna) => cabecalho =>
    {
        var id = cabecalho.Texto("id");
        var codigo = cabecalho.Texto(coluna);
        var aliquota = cabecalho.Texto("aliquota");
        var periodo = cabecalho.Periodo();
        return celulas => new AliquotaDeProduto
        {
            Id = id(celulas),
            Codigo = codigo(celulas),
            Aliquota = aliquota(celulas),
            Periodo = periodo(celulas),
        };
    };
}
