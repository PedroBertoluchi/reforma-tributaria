namespace Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

internal static class RegraDeNomenclatura
{
    public const string InsumosAgropecuarios = "200038";

    private static readonly string[] Siglas =
    [
        "NFe ABI", "NFe", "NFCe", "CTe", "CTe OS", "CT-e Simplificado", "BPe", "BPe TA", "BPe TM", "NF3e", "NFSe",
        "NFSe Via", "NFCom", "DERE", "DIR", "Duimp", "NFAg", "NFGas",
    ];

    public static bool NcmZerado(string? ncm) => ncm is "00" or "00000000";

    public static string SiglaNormalizada(string sigla) =>
        string.Concat(sigla.Where(letra => !char.IsWhiteSpace(letra) && letra != '-' && letra != '_'))
            .ToUpperInvariant();

    public static string SiglaOficial(string sigla)
    {
        var normalizada = SiglaNormalizada(sigla);
        return Siglas.FirstOrDefault(oficial => SiglaNormalizada(oficial) == normalizada) ?? sigla;
    }

    public static bool DocumentoAdmite(BaseDeDados tabelas, string dfe, string classificacaoId, string data) =>
        tabelas.TiposDfeClassificacoes.Por(classificacaoId)
            .Vigentes(data)
            .Any(vinculo => tabelas.TiposDfe.Todas
                .Any(tipo => tipo.Id == vinculo.TipoDeDocumentoId && SiglaNormalizada(tipo.Sigla) == dfe));

    public static bool TemAnexo(BaseDeDados tabelas, TipoDeNomenclatura tipo, string classificacaoId, string data) =>
        tipo.Aplicaveis(tabelas).Vigente(classificacaoId, data) is not null;

    public static bool Aplicavel(
        BaseDeDados tabelas, TipoDeNomenclatura tipo, string codigo, string classificacaoId, string data)
    {
        if (!TemAnexo(tabelas, tipo, classificacaoId, data))
        {
            return true;
        }

        var vinculos = tipo.Aplicaveis(tabelas).Por(classificacaoId)
            .Where(vinculo => codigo.StartsWith(vinculo.Codigo, StringComparison.Ordinal))
            .ToList();
        var vigentes = vinculos.Vigentes(data).ToList();
        if (vigentes.Count == 0)
        {
            return false;
        }

        var excecoes = tipo.Excecoes(tabelas);
        var excetuado = vinculos.Any(vinculo => excecoes.Por(vinculo.Id).Vigentes(data)
            .Any(excecao => codigo.StartsWith(excecao.Codigo, StringComparison.Ordinal)));
        var livre = vigentes.Any(vinculo =>
        {
            var proprias = excecoes.Por(vinculo.Id).ToList();
            return proprias.Count == 0 || proprias.Any(excecao => !excecao.Vigente(data));
        });
        return !excetuado || livre;
    }
}
