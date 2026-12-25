namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal static class NomeDoImposto
{
    public const string CbsIbs = "CBS e IBS";
    public const string Seletivo = "Imposto Seletivo";
}

internal sealed record ClassificacaoVigente(ClassificacaoTributaria Tributaria, SituacaoTributaria Situacao);

internal sealed class Classificador(ContextoDaOperacao contexto)
{
    private readonly BaseDeDados _tabelas = contexto.Tabelas;
    private readonly string _data = contexto.Data;

    public SituacaoTributaria? SituacaoVigente(string id) => _tabelas.SituacoesTributarias.Vigente(id, _data);

    public SituacaoTributaria? SituacaoDoCst(string cst, Tributo tributo)
    {
        foreach (var vinculo in _tabelas.SituacoesDoTributo(tributo))
        {
            if (vinculo.Vigente(_data) && SituacaoVigente(vinculo.Situacao) is { } situacao && situacao.Cst == cst)
            {
                return situacao;
            }
        }

        return null;
    }

    public ClassificacaoVigente Classificar(string codigo, Tributo tributo)
    {
        var numero = tributo.Id();
        foreach (var classificacao in _tabelas.Classificacoes.Por(codigo))
        {
            if (classificacao.Vigente(_data)
                && SituacaoVigente(classificacao.Situacao) is { } situacao
                && _tabelas.SituacoesDoTributo(tributo)
                    .Any(vinculo => vinculo.Situacao == classificacao.Situacao && vinculo.Vigente(_data))
                && _tabelas.Tributos.Vigente(numero, _data) is not null)
            {
                return new ClassificacaoVigente(classificacao, situacao);
            }
        }

        var imposto = tributo == Tributo.Seletivo ? NomeDoImposto.Seletivo : NomeDoImposto.CbsIbs;
        throw _tabelas.ErroDoModelo("ClassificacaoTributariaNaoEncontrada", "MESSAGE1", codigo, _data, imposto);
    }

    public void ConferirCst(ClassificacaoVigente classificacao, string cst, ItemCalculavel item, string imposto)
    {
        var livre = imposto != NomeDoImposto.Seletivo
            && ConversaoDeValor.SemCodigo(item.Ncm)
            && ConversaoDeValor.SemCodigo(item.Nbs);
        if (!livre && classificacao.Situacao.Cst != cst)
        {
            throw _tabelas.Erro(
                "ClassificacaoTributariaNaoVinculadaSituacaoTributaria",
                classificacao.Tributaria.Codigo,
                cst,
                imposto);
        }
    }

    public TratamentoTributario Tratamento(ClassificacaoTributaria classificacao)
    {
        var id = classificacao.Id;
        var vinculo = _tabelas.TratamentosClassificacoes.Vigente(id, _data)
            ?? throw _tabelas.Erro("TratamentoClassificacaoNaoEncontrado", id, _data);
        return _tabelas.Tratamentos.Primeira(vinculo.Tratamento)
            ?? throw _tabelas.Erro("TratamentoTributarioNaoEncontrado", vinculo.Tratamento);
    }
}
