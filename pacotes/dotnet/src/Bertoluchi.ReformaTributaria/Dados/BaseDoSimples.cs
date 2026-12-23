using System.Text.Json;

namespace Bertoluchi.ReformaTributaria;

internal sealed class BaseDoSimples
{
    public BaseDoSimples(string json)
    {
        using var documento = DocumentoDaBase.Abrir(json);
        var tabelas = new TabelasDaBase(documento.RootElement);
        Atividades = tabelas.Linhas("atividades", AtividadeDoSimples.Leitor);
        Enquadramentos = tabelas.Linhas("enquadramentosRegime", EnquadramentoDeRegime.Leitor);
        Regimes = tabelas.Linhas("regimesApuracao", RegimeDeApuracao.Leitor);
        SituacoesDoIss = tabelas.Linhas("situacoesIssParAliquota", SituacaoIssParaAliquota.Leitor);
        AtividadesDosDocumentos = tabelas.Linhas("tiposDfeAtividades", AtividadeDoDocumento.Leitor);
        Documentos = tabelas.Linhas("tiposDfeCalculo", DocumentoDoSimples.Leitor);
        TiposDeReceita = tabelas.Linhas("tiposReceitaBruta", TipoDeReceita.Leitor);
        Transicoes = tabelas.Linhas("transicoesAliquotaCompraGov", TransicaoDeCompraGovernamental.Leitor);
        var regras = DocumentoDaBase.Membro(documento.RootElement, "regras", JsonValueKind.Object);
        Enumeracoes = DocumentoDaBase.Membro(regras, "enumeracoes", JsonValueKind.Object).Clone();
    }

    public IReadOnlyList<AtividadeDoSimples> Atividades { get; }

    public IReadOnlyList<EnquadramentoDeRegime> Enquadramentos { get; }

    public IReadOnlyList<RegimeDeApuracao> Regimes { get; }

    public IReadOnlyList<SituacaoIssParaAliquota> SituacoesDoIss { get; }

    public IReadOnlyList<AtividadeDoDocumento> AtividadesDosDocumentos { get; }

    public IReadOnlyList<DocumentoDoSimples> Documentos { get; }

    public IReadOnlyList<TipoDeReceita> TiposDeReceita { get; }

    public IReadOnlyList<TransicaoDeCompraGovernamental> Transicoes { get; }

    public JsonElement Enumeracoes { get; }
}
