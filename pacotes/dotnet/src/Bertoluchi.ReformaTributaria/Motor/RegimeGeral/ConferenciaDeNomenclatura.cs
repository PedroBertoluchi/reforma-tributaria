using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal readonly record struct ExigenciaDeNomenclatura(bool Ncm, bool Nbs);

internal sealed class ConferenciaDeNomenclatura(ContextoDaOperacao contexto)
{
    private const string InsumosAgropecuariosDiferidos = "515001";

    private readonly BaseDeDados _tabelas = contexto.Tabelas;
    private readonly string _data = contexto.Data;
    private readonly DocumentoFiscal? _documento = contexto.Documento;

    public void Conferir(ItemCalculavel item, ClassificacaoTributaria classificacao)
    {
        if (_documento is not null)
        {
            ConferirDoDocumento(_documento, classificacao, item);
        }
        else if (ConversaoDeValor.SemCodigo(item.Ncm) && ConversaoDeValor.SemCodigo(item.Nbs))
        {
            ValidarAplicavel(TipoDeNomenclatura.Ncm, "", classificacao);
            ValidarAplicavel(TipoDeNomenclatura.Nbs, "", classificacao);
        }
        else if (item.Ncm is { } ncm && ConversaoDeValor.SemCodigo(item.Nbs))
        {
            ValidarAplicavel(TipoDeNomenclatura.Ncm, ncm, classificacao);
        }
        else if (item.Nbs is { } nbs && ConversaoDeValor.SemCodigo(item.Ncm))
        {
            ValidarAplicavel(TipoDeNomenclatura.Nbs, nbs, classificacao);
        }
    }

    public void ExigirVinculoComDocumento(ClassificacaoTributaria classificacao)
    {
        if (_documento is { } documento
            && !_tabelas.TiposDfeClassificacoes.Por(classificacao.Id)
                .Vigentes(_data)
                .Any(vinculo => vinculo.TipoDeDocumentoId == documento.Id))
        {
            throw _tabelas.Erro(
                "ClassificacaoTributariaNaoVinculadaTipoDfe",
                classificacao.Codigo,
                documento.Tipo,
                NomeDoImposto.CbsIbs);
        }
    }

    private void ExigirAplicavel(TipoDeNomenclatura tipo, string codigo, ClassificacaoTributaria classificacao)
    {
        if (!RegraDeNomenclatura.Aplicavel(_tabelas, tipo, codigo, classificacao.Id, _data))
        {
            var erro = tipo == TipoDeNomenclatura.Ncm ? "NcmNaoVinculada" : "NbsNaoVinculada";
            throw _tabelas.Erro(erro, codigo, classificacao.Codigo, NomeDoImposto.CbsIbs);
        }
    }

    private ErroDeCalculo Incompleto(TipoDeNomenclatura tipo) =>
        _tabelas.Erro(tipo == TipoDeNomenclatura.Ncm ? "NcmCompletoNaoInformado" : "NbsCompletoNaoInformado");

    private void ValidarAplicavel(TipoDeNomenclatura tipo, string codigo, ClassificacaoTributaria classificacao)
    {
        var inteiro = codigo.Length == tipo.Tamanho;
        if (RegraDeNomenclatura.TemAnexo(_tabelas, tipo, classificacao.Id, _data) && !inteiro)
        {
            throw Incompleto(tipo);
        }

        if (inteiro)
        {
            ExigirAplicavel(tipo, codigo, classificacao);
        }
    }

    private void ExigirCompleta(TipoDeNomenclatura tipo, string codigo, ClassificacaoTributaria classificacao)
    {
        if (codigo.Length != tipo.Tamanho)
        {
            throw Incompleto(tipo);
        }

        ExigirAplicavel(tipo, codigo, classificacao);
    }

    private void ConferirDoDocumento(
        DocumentoFiscal documento, ClassificacaoTributaria classificacao, ItemCalculavel item)
    {
        var ncm = ConversaoDeValor.SemCodigo(item.Ncm) ? null : item.Ncm;
        var nbs = ConversaoDeValor.SemCodigo(item.Nbs) ? null : item.Nbs;
        var exigida = ExigenciaDoDocumento(documento, classificacao);
        if (exigida is { Ncm: true, Nbs: true })
        {
            ExigirUmaDasDuas(documento, classificacao, ncm, nbs);
        }
        else if (exigida.Ncm)
        {
            if (nbs is not null)
            {
                throw Incompativel(TipoDeNomenclatura.Nbs, documento, classificacao);
            }

            ExigirCompleta(TipoDeNomenclatura.Ncm, ncm ?? "", classificacao);
        }
        else if (exigida.Nbs)
        {
            if (ncm is not null)
            {
                throw Incompativel(TipoDeNomenclatura.Ncm, documento, classificacao);
            }

            ExigirCompleta(TipoDeNomenclatura.Nbs, nbs ?? "", classificacao);
        }
        else
        {
            ConferirNaoExigida(documento, classificacao, ncm, nbs);
        }
    }

    private ExigenciaDeNomenclatura ExigenciaDoDocumento(
        DocumentoFiscal documento, ClassificacaoTributaria classificacao)
    {
        var dfe = documento.Normalizada;
        var id = classificacao.Id;
        if (!RegraDeNomenclatura.DocumentoAdmite(_tabelas, dfe, id, _data))
        {
            return default;
        }

        if (classificacao.Codigo is RegraDeNomenclatura.InsumosAgropecuarios or InsumosAgropecuariosDiferidos)
        {
            return new(dfe is SiglaDeDocumento.Nfe or SiglaDeDocumento.Nfce, dfe == SiglaDeDocumento.Nfse);
        }

        var temNcm = RegraDeNomenclatura.TemAnexo(_tabelas, TipoDeNomenclatura.Ncm, id, _data);
        return dfe == SiglaDeDocumento.Nfse
            ? new(temNcm, RegraDeNomenclatura.TemAnexo(_tabelas, TipoDeNomenclatura.Nbs, id, _data))
            : new(dfe is SiglaDeDocumento.Nfe or SiglaDeDocumento.Nfce && temNcm, false);
    }

    private void ExigirUmaDasDuas(
        DocumentoFiscal documento, ClassificacaoTributaria classificacao, string? ncm, string? nbs)
    {
        if (ncm is not null)
        {
            ExigirCompleta(TipoDeNomenclatura.Ncm, ncm, classificacao);
        }
        else if (nbs is not null)
        {
            ExigirCompleta(TipoDeNomenclatura.Nbs, nbs, classificacao);
        }
        else
        {
            throw _tabelas.Erro(
                "NomenclaturaObrigatoriaNaoInformada",
                classificacao.Codigo,
                RegraDeNomenclatura.SiglaOficial(documento.Sigla));
        }
    }

    private void ConferirNaoExigida(
        DocumentoFiscal documento, ClassificacaoTributaria classificacao, string? ncm, string? nbs)
    {
        var dfe = documento.Normalizada;
        if (dfe is SiglaDeDocumento.Nfse)
        {
            if (ncm is not null)
            {
                throw Incompativel(TipoDeNomenclatura.Ncm, documento, classificacao);
            }
        }
        else if (dfe is SiglaDeDocumento.Nfe or SiglaDeDocumento.Nfce)
        {
            if (nbs is not null)
            {
                throw Incompativel(TipoDeNomenclatura.Nbs, documento, classificacao);
            }
        }
        else if (ncm is not null)
        {
            ValidarAplicavel(TipoDeNomenclatura.Ncm, ncm, classificacao);
        }
        else if (nbs is not null)
        {
            ValidarAplicavel(TipoDeNomenclatura.Nbs, nbs, classificacao);
        }
    }

    private ErroDeCalculo Incompativel(
        TipoDeNomenclatura vedada, DocumentoFiscal documento, ClassificacaoTributaria classificacao) =>
        _tabelas.Erro(
            "NomenclaturaIncompativelTipoDfe",
            vedada.Nome,
            classificacao.Codigo,
            RegraDeNomenclatura.SiglaOficial(documento.Sigla));
}
