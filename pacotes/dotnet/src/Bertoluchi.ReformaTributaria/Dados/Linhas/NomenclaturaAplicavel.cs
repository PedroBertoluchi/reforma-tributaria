using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record NomenclaturaAplicavel : LinhaVigente
{
    public required string Id { get; init; }

    public required string Classificacao { get; init; }

    public required string Codigo { get; init; }

    public static Leitor<NomenclaturaAplicavel> Leitor(string coluna) => cabecalho =>
    {
        var id = cabecalho.Texto("id");
        var classificacao = cabecalho.Texto("classificacao");
        var codigo = cabecalho.Texto(coluna);
        var periodo = cabecalho.Periodo();
        return celulas => new NomenclaturaAplicavel
        {
            Id = id(celulas),
            Classificacao = classificacao(celulas),
            Codigo = codigo(celulas),
            Periodo = periodo(celulas),
        };
    };
}
