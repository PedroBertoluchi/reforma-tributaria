namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record SimplesFalha(string Codigo, string? Campo, string Mensagem);

internal sealed record SimplesTipoDeCodigo(
    string Campo,
    string Nome,
    string Tabela,
    string Excecoes,
    int Tamanho,
    string Incompleto,
    string NaoAplicavel,
    string NaoEncontrado);

internal static class SimplesNomenclatura
{
    public static readonly SimplesTipoDeCodigo Ncm =
        new("ncm", "NCM", "ncmAplicavel", "excecoesNcmAplicavel", 8, "VSN-042", "VSN-047", "VSN-049");

    public static readonly SimplesTipoDeCodigo Nbs =
        new("nbs", "NBS", "nbsAplicavel", "excecoesNbsAplicavel", 9, "VSN-043", "VSN-048", "VSN-050");

    private static readonly string[] Siglas =
    [
        "NFe ABI", "NFe", "NFCe", "CTe", "CTe OS", "CT-e Simplificado", "BPe", "BPe TA", "BPe TM", "NF3e", "NFSe", "NFSe Via", "NFCom", "DERE",
        "DIR", "Duimp", "NFAg", "NFGas",
    ];

    private static string? Preenchido(string? v) => string.IsNullOrEmpty(v) ? null : v;

    public static SimplesFalha? Estrutura(BaseDeDados tabelas, string? ncm, string? nbs, string data)
    {
        ncm = Preenchido(ncm);
        nbs = Preenchido(nbs);
        if (ncm is not null && nbs is not null)
        {
            return new SimplesFalha("VSN-041", "ncm", "Não é permitido informar NCM e NBS simultaneamente para um item");
        }

        (string? Valor, SimplesTipoDeCodigo Tipo)[] codigos = [(ncm, Ncm), (nbs, Nbs)];
        foreach (var (valor, t) in codigos)
        {
            if (valor is not null && (valor.Length != t.Tamanho || valor.AsSpan().IndexOfAnyExceptInRange('0', '9') >= 0))
            {
                return new SimplesFalha("VSN-051", t.Campo,
                    $"O {t.Nome} deve conter exclusivamente {SimplesTexto.Texto(t.Tamanho)} dígitos ASCII, sem espaços ou símbolos.");
            }
        }

        foreach (var (valor, t) in codigos)
        {
            if (valor is not null && !tabelas.Por(t.Campo, valor).Any(l => l.Vigente(data)))
            {
                return new SimplesFalha(t.NaoEncontrado, t.Campo, $"{t.Nome} de código {valor} não encontrada para a data {data}");
            }
        }

        return null;
    }

    private static bool TemAnexo(BaseDeDados tabelas, SimplesTipoDeCodigo t, string id, string data) =>
        tabelas.Por(t.Tabela, id).Any(a => a.Vigente(data));

    private static SimplesFalha Incompleto(SimplesTipoDeCodigo t) => new(t.Incompleto, t.Campo, $"{t.Nome} completo não informado");

    public static SimplesFalha? Criticar(BaseDeDados tabelas, SimplesTipoDeCodigo t, string codigo, Linha c, string data)
    {
        var id = c.S("id");
        if (!TemAnexo(tabelas, t, id, data))
        {
            return null;
        }

        bool Casa(Linha a) => codigo.StartsWith(a.S(t.Campo), StringComparison.Ordinal);
        var vinculos = tabelas.Por(t.Tabela, id).Where(Casa).ToList();
        var aplicavel = vinculos.Any(a => a.Vigente(data));
        var excetuado = vinculos.Any(a => tabelas.Por(t.Excecoes, a.S("id"))
            .Any(e => codigo.StartsWith(e.S(t.Campo), StringComparison.Ordinal) && e.Vigente(data)));
        var livre = vinculos.Where(a => a.Vigente(data)).Any(a =>
        {
            var proprias = tabelas.Por(t.Excecoes, a.S("id"));
            return proprias.Count == 0 || proprias.Any(e => !e.Vigente(data));
        });
        return !aplicavel || (excetuado && !livre)
            ? new SimplesFalha(t.NaoAplicavel, t.Campo,
                $"{t.Nome} de código {codigo} não vinculada à Classificação Tributária de código {c.S("codigo")} (CBS e IBS)")
            : null;
    }

    private static SimplesFalha? Exigir(BaseDeDados tabelas, SimplesTipoDeCodigo t, string codigo, Linha c, string data) =>
        codigo.Length != t.Tamanho ? Incompleto(t) : Criticar(tabelas, t, codigo, c, data);

    private static SimplesFalha? Aplicavel(BaseDeDados tabelas, SimplesTipoDeCodigo t, string codigo, Linha c, string data)
    {
        var inteiro = codigo.Length == t.Tamanho;
        if (TemAnexo(tabelas, t, c.S("id"), data) && !inteiro)
        {
            return Incompleto(t);
        }

        return inteiro ? Criticar(tabelas, t, codigo, c, data) : null;
    }

    private static string Normalizar(string sigla) =>
        string.Concat(sigla.Where(c => !char.IsWhiteSpace(c) && c != '-' && c != '_')).ToUpperInvariant();

    public static SimplesFalha? PorClassificacao(
        BaseDeDados tabelas, string sigla, Linha c, string? ncm, string? nbs, string data)
    {
        ncm = Preenchido(ncm);
        nbs = Preenchido(nbs);
        var dfe = Normalizar(sigla);
        var oficial = Siglas.FirstOrDefault(s => Normalizar(s) == dfe) ?? sigla;
        var id = c.S("id");
        var compativel = tabelas.Por("tiposDfeClassificacoes", id)
            .Where(v => v.Vigente(data))
            .Any(v => tabelas.Todas("tiposDfe").Any(t => t.S("id") == v.S("tipoDfe") && Normalizar(t.S("sigla")) == dfe));
        var nfe = dfe is "NFE" or "NFCE";
        var nfse = dfe == "NFSE";
        var temNcm = TemAnexo(tabelas, Ncm, id, data);
        var temNbs = TemAnexo(tabelas, Nbs, id, data);
        var exige = !compativel ? (false, false)
            : c.S("codigo") == "200038" ? (nfe, nfse)
            : nfse ? (temNcm, temNbs)
            : (nfe && temNcm, false);
        var informado = ncm is not null ? "ncm" : nbs is not null ? "nbs" : null;
        SimplesFalha Incompativel(string nome) => new("VSN-045", informado,
            $"{nome} não permitida para a Classificação Tributária de código {c.S("codigo")} no tipo de documento {oficial}");

        switch (exige)
        {
            case (true, false):
                return nbs is not null ? Incompativel("NBS") : Exigir(tabelas, Ncm, ncm ?? "", c, data);
            case (false, true):
                return ncm is not null ? Incompativel("NCM") : Exigir(tabelas, Nbs, nbs ?? "", c, data);
            case (true, true):
                if (ncm is not null)
                {
                    return Exigir(tabelas, Ncm, ncm, c, data);
                }

                return nbs is not null
                    ? Exigir(tabelas, Nbs, nbs, c, data)
                    : new SimplesFalha("VSN-044", null,
                        $"A Classificação Tributária de código {c.S("codigo")} exige NCM ou NBS completo para o tipo de documento {oficial}");
            default:
                if (ncm is null && nbs is null)
                {
                    return null;
                }

                if (ncm is not null && nfse)
                {
                    return Incompativel("NCM");
                }

                if (nbs is not null && nfe)
                {
                    return Incompativel("NBS");
                }

                if (nfe || nfse)
                {
                    return null;
                }

                return ncm is not null ? Aplicavel(tabelas, Ncm, ncm, c, data) : Aplicavel(tabelas, Nbs, nbs!, c, data);
        }
    }
}
