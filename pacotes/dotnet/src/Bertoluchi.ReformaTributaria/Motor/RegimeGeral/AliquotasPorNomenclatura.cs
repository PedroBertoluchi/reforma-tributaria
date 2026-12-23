namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed record VinculosDeAliquota(
    Func<BaseDeDados, Tabela<CodigoDeNomenclatura>> Codigos,
    Func<BaseDeDados, Tabela<AliquotaDeProduto>> Vinculos,
    Func<BaseDeDados, Tabela<AliquotaDaBase>> Aliquotas,
    Func<BaseDeDados, Tabela<ExcecaoDeNomenclatura>> Excecoes);

internal sealed class AliquotasPorNomenclatura(ContextoDaOperacao contexto)
{
    private static readonly VinculosDeAliquota AdValoremDeProduto = new(
        tabelas => tabelas.Ncm,
        tabelas => tabelas.AliquotasAdValoremProduto,
        tabelas => tabelas.AliquotasAdValorem,
        tabelas => tabelas.ExcecoesAdValoremProduto);
    private static readonly VinculosDeAliquota AdRemDeProduto = new(
        tabelas => tabelas.Ncm,
        tabelas => tabelas.AliquotasAdRemProduto,
        tabelas => tabelas.AliquotasAdRem,
        tabelas => tabelas.ExcecoesAdRemProduto);
    private static readonly VinculosDeAliquota AdValoremDeServico = new(
        tabelas => tabelas.Nbs,
        tabelas => tabelas.AliquotasAdValoremServico,
        tabelas => tabelas.AliquotasAdValorem,
        tabelas => tabelas.ExcecoesAdValoremServico);

    private readonly BaseDeDados _tabelas = contexto.Tabelas;
    private readonly string _data = contexto.Data;

    public AliquotaDaBase? SeletivoAdValoremDoProduto(string ncm) =>
        Vinculadas(AdValoremDeProduto, ncm, Tributo.Seletivo).FirstOrDefault();

    public AliquotaDaBase? SeletivoAdRemDoProduto(string ncm) =>
        Vinculadas(AdRemDeProduto, ncm, Tributo.Seletivo).FirstOrDefault();

    public bool ServicoTemSeletivo(string nbs) =>
        Vinculadas(AdValoremDeServico, nbs, Tributo.Seletivo).Any();

    public AliquotaDaBase? DoServico(string nbs, Tributo tributo, string? classificacao) => Unica(
        Vinculadas(AdValoremDeServico, nbs, tributo)
            .Where(aliquota => classificacao is null || aliquota.Classificacao == classificacao));

    public AliquotaDaBase? Unica(IEnumerable<AliquotaDaBase> achadas) => achadas.Take(2).ToList() switch
    {
        [] => null,
        [var unica] => unica,
        _ => throw _tabelas.ErroGenerico("Consulta retornou múltiplos valores quando apenas um era esperado."),
    };

    private bool EstaExcetuado(VinculosDeAliquota vinculos, string vinculo, string codigo) =>
        vinculos.Excecoes(_tabelas).Por(vinculo)
            .Vigentes(_data)
            .Any(excecao => codigo.StartsWith(excecao.Codigo, StringComparison.Ordinal));

    private IEnumerable<AliquotaDaBase> Vinculadas(VinculosDeAliquota vinculos, string codigo, Tributo tributo)
    {
        if (vinculos.Codigos(_tabelas).Primeira(codigo) is null)
        {
            yield break;
        }

        var numero = tributo.Id();
        for (var tamanho = codigo.Length; tamanho > 0; tamanho--)
        {
            var prefixo = codigo[..tamanho];
            foreach (var vinculada in vinculos.Vinculos(_tabelas).Por(prefixo).Vigentes(_data))
            {
                if (vinculos.Aliquotas(_tabelas).Primeira(vinculada.Aliquota) is { } aliquota
                    && aliquota.Tributo == numero
                    && !EstaExcetuado(vinculos, vinculada.Id, codigo)
                    && !EstaExcetuado(vinculos, vinculada.Id, prefixo))
                {
                    yield return aliquota;
                }
            }
        }
    }
}
