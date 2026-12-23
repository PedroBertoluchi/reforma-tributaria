using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed class NomenclaturaPorClassificacao(
    BaseDeDados tabelas, ClassificacaoTributaria classificacao, string sigla, string data)
{
    private sealed record Exigencia(bool Ncm, bool Nbs);

    private readonly string _dfe = RegraDeNomenclatura.SiglaNormalizada(sigla);

    private bool DeMercadoria => _dfe is SiglaDeDocumento.Nfe or SiglaDeDocumento.Nfce;

    private bool DeServico => _dfe == SiglaDeDocumento.Nfse;

    public FalhaDeNomenclatura? Criticar(CodigosDoItem codigos) => Exigidas() switch
    {
        { Ncm: true, Nbs: true } => ExigirUmDosDois(codigos),
        { Ncm: true } => ExigirSomente(NomenclaturaDoSimples.Ncm, NomenclaturaDoSimples.Nbs, codigos),
        { Nbs: true } => ExigirSomente(NomenclaturaDoSimples.Nbs, NomenclaturaDoSimples.Ncm, codigos),
        _ => ConferirFacultativos(codigos),
    };

    private Exigencia Exigidas()
    {
        if (!RegraDeNomenclatura.DocumentoAdmite(tabelas, _dfe, classificacao.Id, data))
        {
            return new Exigencia(false, false);
        }

        if (classificacao.Codigo == RegraDeNomenclatura.InsumosAgropecuarios)
        {
            return new Exigencia(DeMercadoria, DeServico);
        }

        return DeServico
            ? new Exigencia(TemAnexo(NomenclaturaDoSimples.Ncm), TemAnexo(NomenclaturaDoSimples.Nbs))
            : new Exigencia(DeMercadoria && TemAnexo(NomenclaturaDoSimples.Ncm), false);
    }

    private FalhaDeNomenclatura? ExigirUmDosDois(CodigosDoItem codigos)
    {
        if (codigos.Ncm is { } ncm)
        {
            return ExigirCompleto(NomenclaturaDoSimples.Ncm, ncm);
        }

        return codigos.Nbs is { } nbs
            ? ExigirCompleto(NomenclaturaDoSimples.Nbs, nbs)
            : new FalhaDeNomenclatura(FalhasDoSimples.NomenclaturaExigida, null,
                $"A Classificação Tributária de código {classificacao.Codigo} exige NCM ou NBS completo "
                    + $"para o tipo de documento {RegraDeNomenclatura.SiglaOficial(sigla)}");
    }

    private FalhaDeNomenclatura? ExigirSomente(
        TipoDeCodigo exigido, TipoDeCodigo vedado, CodigosDoItem codigos) =>
        codigos.CodigoDe(vedado) is null
            ? ExigirCompleto(exigido, codigos.CodigoDe(exigido) ?? "")
            : Incompativel(vedado, codigos);

    private FalhaDeNomenclatura? ConferirFacultativos(CodigosDoItem codigos)
    {
        if (codigos.Ncm is not null && DeServico)
        {
            return Incompativel(NomenclaturaDoSimples.Ncm, codigos);
        }

        if (codigos.Nbs is not null && DeMercadoria)
        {
            return Incompativel(NomenclaturaDoSimples.Nbs, codigos);
        }

        if (DeMercadoria || DeServico)
        {
            return null;
        }

        if (codigos.Ncm is { } ncm)
        {
            return CriticarSeCompleto(NomenclaturaDoSimples.Ncm, ncm);
        }

        return codigos.Nbs is { } nbs ? CriticarSeCompleto(NomenclaturaDoSimples.Nbs, nbs) : null;
    }

    private bool TemAnexo(TipoDeCodigo tipo) =>
        RegraDeNomenclatura.TemAnexo(tabelas, tipo.Nomenclatura, classificacao.Id, data);

    private FalhaDeNomenclatura? CriticarCompleto(TipoDeCodigo tipo, string codigo) =>
        NomenclaturaDoSimples.Criticar(tabelas, tipo, codigo, classificacao, data);

    private static FalhaDeNomenclatura Incompleto(TipoDeCodigo tipo) =>
        new(tipo.Incompleto, tipo.Campo, $"{tipo.Nome} completo não informado");

    private FalhaDeNomenclatura? ExigirCompleto(TipoDeCodigo tipo, string codigo) =>
        codigo.Length == tipo.Tamanho ? CriticarCompleto(tipo, codigo) : Incompleto(tipo);

    private FalhaDeNomenclatura? CriticarSeCompleto(TipoDeCodigo tipo, string codigo)
    {
        if (codigo.Length == tipo.Tamanho)
        {
            return CriticarCompleto(tipo, codigo);
        }

        return TemAnexo(tipo) ? Incompleto(tipo) : null;
    }

    private FalhaDeNomenclatura Incompativel(TipoDeCodigo vedado, CodigosDoItem codigos) => new(
        FalhasDoSimples.NomenclaturaVedada,
        codigos.Ncm is not null ? NomenclaturaDoSimples.Ncm.Campo : NomenclaturaDoSimples.Nbs.Campo,
        $"{vedado.Nome} não permitida para a Classificação Tributária de código {classificacao.Codigo} "
            + $"no tipo de documento {RegraDeNomenclatura.SiglaOficial(sigla)}");
}
