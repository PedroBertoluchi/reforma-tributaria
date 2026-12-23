using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed record TratamentoDaClassificacao : LinhaVigente
{
    public required string Classificacao { get; init; }

    public required string Tratamento { get; init; }

    public static Func<JsonElement[], TratamentoDaClassificacao> Leitor(Cabecalho cabecalho)
    {
        var classificacao = cabecalho.Texto("classificacao");
        var tratamento = cabecalho.Texto("tratamento");
        var periodo = cabecalho.Periodo();
        return celulas => new TratamentoDaClassificacao
        {
            Classificacao = classificacao(celulas),
            Tratamento = tratamento(celulas),
            Periodo = periodo(celulas),
        };
    }
}
