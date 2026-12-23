namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record SituacaoDoIss(string Regra, string Tipo);

internal sealed record EscolhaDeAliquota
{
    public const string ParUnico = "PAR_UNICO";
    public const string SemRedistribuicao = "SEM_REDISTRIBUICAO";
    public const string FatorRAusente = "FATOR_R_AUSENTE";

    public string? Anexo { get; init; }

    public string? Tipo { get; init; }

    public string? Regra { get; init; }

    public ParDeAliquotas? Par { get; init; }

    public bool SemAusente { get; init; }

    public string? Caminho { get; init; }

    public string Motivo { get; init; } = "";
}

internal sealed class SeletorDeAliquota(Contexto contexto, LinhaDeAliquotas linha)
{
    private const string IssForaDoSimples = "ISS_FORA_DO_SIMPLES";

    public EscolhaDeAliquota Escolher(
        AtividadeDoSimples atividade, bool admissivel, IReadOnlyDictionary<string, int> fatos)
    {
        if (!admissivel)
        {
            return new EscolhaDeAliquota { Regra = "DOCUMENTO", Motivo = "ATIVIDADE_INADMISSIVEL_NO_DOCUMENTO" };
        }

        if (SemAnexo(atividade) is { } semAnexo)
        {
            return semAnexo;
        }

        if (AnexoDaAtividade(atividade) is not { } anexo)
        {
            return new EscolhaDeAliquota { Motivo = EscolhaDeAliquota.FatorRAusente };
        }

        var situacao = AnexoInformado.RedistribuiIss(anexo)
            ? ClassificarIss(atividade, fatos)
            : new SituacaoDoIss("ANEXO_SEM_ISS", EscolhaDeAliquota.ParUnico);
        return DoPar(anexo, situacao);
    }

    private static EscolhaDeAliquota? SemAnexo(AtividadeDoSimples atividade) =>
        atividade.AnexoComFatorR is not null || atividade.AnexoSemFatorR is not null
            ? null
            : new EscolhaDeAliquota
            {
                Tipo = "SEM_ALIQUOTA",
                Regra = "ATIVIDADE_NAO_TRIBUTADA",
                Par = new ParDeAliquotas(DecimalExato.Zero, DecimalExato.Zero),
                Motivo = "ATIVIDADE_SEM_ANEXO",
            };

    private string? AnexoDaAtividade(AtividadeDoSimples atividade)
    {
        if (atividade.AnexoComFatorR is not { } comFatorR)
        {
            return atividade.AnexoSemFatorR;
        }

        if (linha.FatorR is not { } fatorR)
        {
            return null;
        }

        return fatorR ? comFatorR : atividade.AnexoSemFatorR ?? "";
    }

    private SituacaoDoIss ClassificarIss(AtividadeDoSimples atividade, IReadOnlyDictionary<string, int> fatos)
    {
        if (linha.Impedimento)
        {
            return new SituacaoDoIss(IssForaDoSimples, EscolhaDeAliquota.SemRedistribuicao);
        }

        if (SituacaoDeclarada(IssForaDoSimples, fatos) is { } foraDoSimples)
        {
            return foraDoSimples;
        }

        if (!atividade.IssNoSimples)
        {
            return new SituacaoDoIss("ATIVIDADE_SEM_ISS", EscolhaDeAliquota.SemRedistribuicao);
        }

        return SituacaoDeclarada("ISS_NAO_INCIDE", fatos)
            ?? SituacaoDeclarada("ISENCAO_MUNICIPAL", fatos)
            ?? SituacaoDeclarada("ISS_RETIDO", fatos)
            ?? new SituacaoDoIss("PADRAO", "COM_REDISTRIBUICAO");
    }

    private SituacaoDoIss? SituacaoDeclarada(string regra, IReadOnlyDictionary<string, int> fatos) =>
        contexto.Catalogo.Tabelas.SituacoesDoIss.Vigentes(contexto.Data)
            .Where(situacao => situacao.Regra == regra
                && fatos.TryGetValue(situacao.Campo, out var fato)
                && fato == situacao.Valor)
            .OrderBy(situacao => situacao.Ordem)
            .ThenBy(situacao => situacao.Id)
            .Select(situacao => new SituacaoDoIss(situacao.Regra, situacao.TipoDeAliquota))
            .FirstOrDefault();

    private EscolhaDeAliquota DoPar(string anexo, SituacaoDoIss situacao)
    {
        var doAnexo = linha.DoAnexo(anexo);
        var semRedistribuicao = situacao.Tipo == EscolhaDeAliquota.SemRedistribuicao;
        var proprio = semRedistribuicao ? doAnexo?.SemRedistribuicao : null;
        var par = proprio ?? doAnexo?.Par;
        return new EscolhaDeAliquota
        {
            Anexo = anexo,
            Tipo = situacao.Tipo,
            Regra = situacao.Regra,
            Motivo = par?.Cbs is null ? "ANEXO_SEM_ALIQUOTA" : "RESOLVIDA",
            Par = par,
            SemAusente = semRedistribuicao && proprio is null,
            Caminho = proprio is null
                ? LinhaDeAliquotas.Caminho(anexo)
                : LinhaDeAliquotas.CaminhoSemRedistribuicao(anexo),
        };
    }
}
