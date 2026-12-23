using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed partial class BaseDeDados(TabelasDaBase tabelas, JsonElement raiz)
{
    public const string TabelaDeSituacoes = "situacoesTributarias";

    public static BaseDeDados Ler(string json)
    {
        using var documento = DocumentoDaBase.Abrir(json);
        var raiz = documento.RootElement;
        return new BaseDeDados(new TabelasDaBase(raiz), raiz);
    }

    public Tabela<AliquotaDaBase> AliquotasAdRem { get; } =
        tabelas.Indexada("aliquotasAdRem", AliquotaDaBase.Leitor, linha => linha.Id);

    public Tabela<AliquotaDaBase> AliquotasAdValorem { get; } =
        tabelas.Indexada("aliquotasAdValorem", AliquotaDaBase.LeitorPorClassificacao, linha => linha.Id);

    public Tabela<AliquotaDaBase> AliquotasReferencia { get; } =
        tabelas.Indexada("aliquotasReferencia", AliquotaDaBase.Leitor, linha => linha.Tributo);

    public Tabela<AliquotaDeProduto> AliquotasAdRemProduto { get; } =
        tabelas.Indexada("aliquotasAdRemProduto", AliquotaDeProduto.Leitor("ncm"), linha => linha.Codigo);

    public Tabela<AliquotaDeProduto> AliquotasAdValoremProduto { get; } =
        tabelas.Indexada("aliquotasAdValoremProduto", AliquotaDeProduto.Leitor("ncm"), linha => linha.Codigo);

    public Tabela<AliquotaDeProduto> AliquotasAdValoremServico { get; } =
        tabelas.Indexada("aliquotasAdValoremServico", AliquotaDeProduto.Leitor("nbs"), linha => linha.Codigo);

    public Tabela<AliquotaDoEnte> AliquotasPadrao { get; } =
        tabelas.Indexada("aliquotasPadrao", AliquotaDoEnte.Leitor, linha => linha.Referencia);

    public Tabela<ClassificacaoTributaria> Classificacoes { get; } =
        tabelas.Indexada("classificacoes", ClassificacaoTributaria.Leitor, linha => linha.Codigo);

    public Tabela<ExcecaoDeNomenclatura> ExcecoesAdRemProduto { get; } =
        tabelas.Indexada("excecoesAdRemProduto", ExcecaoDeNomenclatura.Leitor("ncm"), linha => linha.Vinculo);

    public Tabela<ExcecaoDeNomenclatura> ExcecoesAdValoremProduto { get; } =
        tabelas.Indexada("excecoesAdValoremProduto", ExcecaoDeNomenclatura.Leitor("ncm"), linha => linha.Vinculo);

    public Tabela<ExcecaoDeNomenclatura> ExcecoesAdValoremServico { get; } =
        tabelas.Indexada("excecoesAdValoremServico", ExcecaoDeNomenclatura.Leitor("nbs"), linha => linha.Vinculo);

    public Tabela<ExcecaoDeNomenclatura> ExcecoesNbsAplicavel { get; } =
        tabelas.Indexada("excecoesNbsAplicavel", ExcecaoDeNomenclatura.Leitor("nbs"), linha => linha.Vinculo);

    public Tabela<ExcecaoDeNomenclatura> ExcecoesNcmAplicavel { get; } =
        tabelas.Indexada("excecoesNcmAplicavel", ExcecaoDeNomenclatura.Leitor("ncm"), linha => linha.Vinculo);

    public Tabela<Fundamentacao> Fundamentacoes { get; } =
        tabelas.Indexada("fundamentacoes", Fundamentacao.Leitor, linha => linha.Classificacao);

    public Tabela<MunicipioDaBase> Municipios { get; } =
        tabelas.Indexada("municipios", MunicipioDaBase.Leitor, linha => linha.Codigo);

    public Tabela<CodigoDeNomenclatura> Nbs { get; } =
        tabelas.Indexada("nbs", CodigoDeNomenclatura.Leitor, linha => linha.Codigo);

    public Tabela<CodigoDeNomenclatura> Ncm { get; } =
        tabelas.Indexada("ncm", CodigoDeNomenclatura.Leitor, linha => linha.Codigo);

    public Tabela<NomenclaturaAplicavel> NbsAplicavel { get; } =
        tabelas.Indexada("nbsAplicavel", NomenclaturaAplicavel.Leitor("nbs"), linha => linha.Classificacao);

    public Tabela<NomenclaturaAplicavel> NcmAplicavel { get; } =
        tabelas.Indexada("ncmAplicavel", NomenclaturaAplicavel.Leitor("ncm"), linha => linha.Classificacao);

    public Tabela<ReducaoDeAliquota> PercentuaisReducao { get; } =
        tabelas.Indexada("percentuaisReducao", ReducaoDeAliquota.Leitor, linha => linha.Classificacao);

    public IReadOnlyList<RedutorDeCompraGovernamental> RedutoresDeCompraGovernamental { get; } =
        tabelas.Linhas("redutoresCompraGovernamental", RedutorDeCompraGovernamental.Leitor);

    public Tabela<SituacaoTributaria> SituacoesTributarias { get; } =
        tabelas.Indexada(TabelaDeSituacoes, SituacaoTributaria.Leitor, linha => linha.Id);

    public Tabela<TipoDeDocumento> TiposDfe { get; } =
        tabelas.Indexada("tiposDfe", TipoDeDocumento.Leitor, linha => linha.Tipo);

    public Tabela<DocumentoDaClassificacao> TiposDfeClassificacoes { get; } =
        tabelas.Indexada("tiposDfeClassificacoes", DocumentoDaClassificacao.Leitor, linha => linha.Classificacao);

    public IReadOnlyList<TransferenciaDeCbs> TransferenciasDeCbs { get; } =
        tabelas.Linhas("transferenciasCbs", TransferenciaDeCbs.Leitor);

    public Tabela<TratamentoTributario> Tratamentos { get; } =
        tabelas.Indexada("tratamentos", TratamentoTributario.Leitor, linha => linha.Id);

    public Tabela<TratamentoDaClassificacao> TratamentosClassificacoes { get; } =
        tabelas.Indexada("tratamentosClassificacoes", TratamentoDaClassificacao.Leitor, linha => linha.Classificacao);

    public Tabela<TributoDaBase> Tributos { get; } =
        tabelas.Indexada("tributos", TributoDaBase.Leitor, linha => linha.Id);

    public Tabela<SituacaoDoTributo> TributosSituacoes { get; } =
        tabelas.Indexada("tributosSituacoes", SituacaoDoTributo.Leitor, linha => linha.Tributo);

    public Tabela<UnidadeDaFederacao> Ufs { get; } =
        tabelas.Indexada("ufs", UnidadeDaFederacao.Leitor, linha => linha.Sigla);

    private readonly Erros _erros = LerErros(raiz);

    public IEnumerable<SituacaoDoTributo> SituacoesDoTributo(Tributo tributo) => TributosSituacoes.Por(tributo.Id());

    public DecimalExato? AliquotaDeReferencia(string tributo, string data) =>
        AliquotasReferencia.Vigente(tributo, data)?.Valor;
}
