namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed partial class Calculo
{
    private static readonly string[] Siglas =
    [
        "NFe ABI", "NFe", "NFCe", "CTe", "CTe OS", "CT-e Simplificado", "BPe", "BPe TA", "BPe TM", "NF3e", "NFSe", "NFSe Via",
        "NFCom", "DERE", "DIR", "Duimp", "NFAg", "NFGas",
    ];

    private static string Normalizar(string sigla) =>
        string.Concat(sigla.Where(c => !char.IsWhiteSpace(c) && c != '-' && c != '_')).ToUpperInvariant();

    private void Criticar(string campo, string codigo, Linha c)
    {
        var (tabela, excecoes, erro) = campo == "ncm"
            ? ("ncmAplicavel", "excecoesNcmAplicavel", "NcmNaoVinculada")
            : ("nbsAplicavel", "excecoesNbsAplicavel", "NbsNaoVinculada");
        var id = c.S("id");
        if (!TemAnexo(tabela, id))
        {
            return;
        }

        var casam = _base.Por(tabela, id).Where(a => codigo.StartsWith(a.S(campo), StringComparison.Ordinal)).ToList();
        var aplicavel = casam.Any(a => a.Vigente(_data));
        var excetuado = casam.Any(a => Excecao(excecoes, campo, a.S("id"), codigo));
        var livre = casam.Where(a => a.Vigente(_data)).Any(a =>
        {
            var proprias = _base.Todas(excecoes).Where(e => e.S("vinculo") == a.S("id")).ToList();
            return proprias.Count == 0 || proprias.Any(e => !e.Vigente(_data));
        });
        if (!aplicavel || (excetuado && !livre))
        {
            throw _base.Erro(erro, "MESSAGE", codigo, c.S("codigo"), "CBS e IBS");
        }
    }

    private ErroDeCalculo Incompleto(string campo) =>
        _base.Erro(campo == "ncm" ? "NcmCompletoNaoInformado" : "NbsCompletoNaoInformado", "MESSAGE");

    private static int TamanhoCompleto(string campo) => campo == "ncm" ? 8 : 9;

    private void ValidarAplicavel(string campo, string codigo, Linha c)
    {
        var inteiro = codigo.Length == TamanhoCompleto(campo);
        if (TemAnexo(campo == "ncm" ? "ncmAplicavel" : "nbsAplicavel", c.S("id")) && !inteiro)
        {
            throw Incompleto(campo);
        }

        if (inteiro)
        {
            Criticar(campo, codigo, c);
        }
    }

    private void Exigir(string campo, string codigo, Linha c)
    {
        if (codigo.Length != TamanhoCompleto(campo))
        {
            throw Incompleto(campo);
        }

        Criticar(campo, codigo, c);
    }

    private void Vinculado(Documento d, Linha c)
    {
        if (!_base.Por("tiposDfeClassificacoes", c.S("id")).Any(v => v.Vigente(_data) && v.S("tipoDfe") == d.Id))
        {
            throw _base.Erro("ClassificacaoTributariaNaoVinculadaTipoDfe", "MESSAGE", c.S("codigo"), d.Tipo, "CBS e IBS");
        }
    }

    private void Nomenclatura(Documento d, Linha c, Item item)
    {
        var ncm = Vazio(item.Ncm) ? null : item.Ncm;
        var nbs = Vazio(item.Nbs) ? null : item.Nbs;
        var dfe = d.Normalizada;
        var id = c.S("id");
        var compativel = _base.Por("tiposDfeClassificacoes", id).Where(v => v.Vigente(_data)).Any(v =>
            _base.Todas("tiposDfe").Any(t => t.S("id") == v.S("tipoDfe") && Normalizar(t.S("sigla")) == dfe));
        var temNcm = TemAnexo("ncmAplicavel", id);
        var temNbs = TemAnexo("nbsAplicavel", id);
        var aceitaNcm = dfe is "NFSE" or "NFE" or "NFCE";
        var (exigeNcm, exigeNbs) = !compativel ? (false, false)
            : c.S("codigo") is "200038" or "515001" ? (dfe is "NFE" or "NFCE", dfe == "NFSE")
            : dfe == "NFSE" ? (temNcm, temNbs)
            : (aceitaNcm && temNcm, false);
        var sigla = Siglas.FirstOrDefault(s => Normalizar(s) == dfe) ?? d.Sigla;
        ErroDeCalculo Incompativel(string n) => _base.Erro("NomenclaturaIncompativelTipoDfe", "MESSAGE", n, c.S("codigo"), sigla);
        if (exigeNcm && exigeNbs)
        {
            if (ncm is not null)
            {
                Exigir("ncm", ncm, c);
            }
            else if (nbs is not null)
            {
                Exigir("nbs", nbs, c);
            }
            else
            {
                throw _base.Erro("NomenclaturaObrigatoriaNaoInformada", "MESSAGE", c.S("codigo"), sigla);
            }
        }
        else if (exigeNcm)
        {
            if (nbs is not null)
            {
                throw Incompativel("NBS");
            }

            Exigir("ncm", ncm ?? "", c);
        }
        else if (exigeNbs)
        {
            if (ncm is not null)
            {
                throw Incompativel("NCM");
            }

            Exigir("nbs", nbs ?? "", c);
        }
        else if (ncm is null && nbs is null)
        {
            return;
        }
        else if (aceitaNcm)
        {
            if (ncm is not null && dfe == "NFSE")
            {
                throw Incompativel("NCM");
            }

            if (nbs is not null && dfe != "NFSE")
            {
                throw Incompativel("NBS");
            }
        }
        else if (ncm is not null)
        {
            ValidarAplicavel("ncm", ncm, c);
        }
        else
        {
            ValidarAplicavel("nbs", nbs!, c);
        }
    }
}
