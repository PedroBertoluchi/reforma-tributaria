using System.Globalization;
using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record SimplesAliquota(DecimalExato? PCbs, DecimalExato? PIbs);

internal sealed record SimplesAliquotasDoAnexo(SimplesAliquota Par, SimplesAliquota? SemRedistribuicao);

internal sealed record SimplesEscolha
{
    public string? Anexo { get; init; }

    public string? Tipo { get; init; }

    public string? Regra { get; init; }

    public SimplesAliquota? Par { get; init; }

    public bool SemAusente { get; init; }

    public string? Caminho { get; init; }

    public string Motivo { get; init; } = "";
}

internal sealed class SimplesLinhas
{
    public const string Descricao = "até 3 dígitos inteiros e até 34 casas decimais, sem notação científica (ex.: 1.6839)";

    private readonly Dictionary<string, SimplesAliquotasDoAnexo> _anexos;

    private SimplesLinhas(bool? fatorR, bool impedimento, Dictionary<string, SimplesAliquotasDoAnexo> anexos)
    {
        FatorR = fatorR;
        Impedimento = impedimento;
        _anexos = anexos;
    }

    public bool? FatorR { get; }

    public bool Impedimento { get; }

    private static bool Digitos(ReadOnlySpan<char> parte, int maximo) =>
        !parte.IsEmpty && parte.Length <= maximo && parte.IndexOfAnyExceptInRange('0', '9') < 0;

    private static bool Formato(string t, int inteiros, int casas)
    {
        var ponto = t.IndexOf('.', StringComparison.Ordinal);
        return ponto < 0 ? Digitos(t, inteiros) : Digitos(t.AsSpan(0, ponto), inteiros) && Digitos(t.AsSpan(ponto + 1), casas);
    }

    public static DecimalExato? Converter(string valor, int inteiros, int casas, string descricao, out string detalhe)
    {
        detalhe = "";
        var texto = SimplesTexto.Aparar(valor);
        if (Formato(texto, inteiros, casas) && DecimalExato.TentarLer(texto, out var v))
        {
            return v;
        }

        detalhe = texto.StartsWith('-') && Formato(texto[1..], inteiros, casas)
            ? $"O valor não pode ser negativo, recebido: '{valor}'."
            : $"O valor não é um número decimal válido, recebido: '{valor}'. Informe {descricao}.";
        return null;
    }

    public static SimplesLinhas? Ler(SimplesCatalogo catalogo, SimplesEfetivas efetivas, JsonArray erros)
    {
        var anexos = new Dictionary<string, SimplesAliquotasDoAnexo>(StringComparer.Ordinal);
        var antes = erros.Count;
        foreach (var (sigla, anexo) in efetivas.Anexos)
        {
            DecimalExato? Um(string? texto, string caminho, string campo, string codigo)
            {
                if (SimplesTexto.Informado(texto) is not { } valor)
                {
                    return null;
                }

                var lido = Converter(valor, 3, 34, Descricao, out var detalhe);
                if (lido is null)
                {
                    erros.Add((JsonNode)catalogo.Erro(codigo, $"#/aliquotasEfetivas/anexo{sigla}{caminho}/{campo}", detalhe));
                }

                return lido;
            }

            SimplesAliquota Par(SimplesPar p, string caminho) =>
                new(Um(p.PCbs, caminho, "pCBSSN", "VSN-005"), Um(p.PIbs, caminho, "pIBSSN", "VSN-007"));

            var principal = Par(anexo.Par, "");
            var sem = anexo.SemRedistribuicao is { } s && (!SimplesTexto.Branco(s.PCbs) || !SimplesTexto.Branco(s.PIbs))
                ? Par(s, "/semRedistribuicaoISS")
                : null;
            anexos[sigla] = new SimplesAliquotasDoAnexo(principal, sem);
        }

        return erros.Count == antes ? new SimplesLinhas(efetivas.FatorR, efetivas.Impedimento, anexos) : null;
    }

    private static (string Regra, string Tipo)? Situacao(SimplesCatalogo catalogo, string data, string regra, IReadOnlyDictionary<string, int> fatos)
    {
        static long Ordem(Linha l, string coluna) =>
            long.TryParse(l.S(coluna), NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var v) ? v : 0;

        var achada = catalogo.Vigentes("situacoesIssParAliquota", data)
            .Where(s => s.S("regra") == regra && fatos.TryGetValue(s.S("campo"), out var v) && SimplesTexto.Texto(v) == s.S("valor"))
            .OrderBy(s => Ordem(s, "ordem"))
            .ThenBy(s => Ordem(s, "id"))
            .FirstOrDefault();
        return achada is null ? null : (achada.S("regra"), achada.S("tipoAliquota"));
    }

    public SimplesEscolha Escolher(SimplesCatalogo catalogo, string data, Linha atividade, bool admissivel, IReadOnlyDictionary<string, int> fatos)
    {
        if (!admissivel)
        {
            return new SimplesEscolha { Regra = "DOCUMENTO", Motivo = "ATIVIDADE_INADMISSIVEL_NO_DOCUMENTO" };
        }

        var comFator = atividade.S("anexoComFatorR");
        var semFator = atividade.S("anexoSemFatorR");
        if (comFator.Length == 0 && semFator.Length == 0)
        {
            return new SimplesEscolha
            {
                Tipo = "SEM_ALIQUOTA",
                Regra = "ATIVIDADE_NAO_TRIBUTADA",
                Par = new SimplesAliquota(DecimalExato.Zero, DecimalExato.Zero),
                Motivo = "ATIVIDADE_SEM_ANEXO",
            };
        }

        var anexo = semFator;
        if (comFator.Length > 0)
        {
            if (FatorR is not { } fatorR)
            {
                return new SimplesEscolha { Motivo = "FATOR_R_AUSENTE" };
            }

            anexo = fatorR ? comFator : semFator;
        }

        var doAnexo = _anexos.GetValueOrDefault(anexo);
        var par = doAnexo?.Par;
        var caminho = "anexo" + anexo;
        SimplesEscolha Escolhida(string tipo, string regra, SimplesAliquota? escolhido, bool semAusente, string onde) => new()
        {
            Anexo = anexo,
            Tipo = tipo,
            Regra = regra,
            Motivo = escolhido?.PCbs is null ? "ANEXO_SEM_ALIQUOTA" : "RESOLVIDA",
            Par = escolhido,
            SemAusente = semAusente,
            Caminho = onde,
        };

        if (anexo is not ("III" or "IV" or "V"))
        {
            return Escolhida("PAR_UNICO", "ANEXO_SEM_ISS", par, false, caminho);
        }

        const string Sem = "SEM_REDISTRIBUICAO";
        (string Regra, string Tipo) situacao;
        if (Impedimento)
        {
            situacao = ("ISS_FORA_DO_SIMPLES", Sem);
        }
        else if (Situacao(catalogo, data, "ISS_FORA_DO_SIMPLES", fatos) is { } fora)
        {
            situacao = fora;
        }
        else if (!atividade.B("inIssNoSimples"))
        {
            situacao = ("ATIVIDADE_SEM_ISS", Sem);
        }
        else
        {
            situacao = Situacao(catalogo, data, "ISS_NAO_INCIDE", fatos)
                ?? Situacao(catalogo, data, "ISENCAO_MUNICIPAL", fatos)
                ?? Situacao(catalogo, data, "ISS_RETIDO", fatos)
                ?? ("PADRAO", "COM_REDISTRIBUICAO");
        }

        if (situacao.Tipo != Sem)
        {
            return Escolhida(situacao.Tipo, situacao.Regra, par, false, caminho);
        }

        return doAnexo?.SemRedistribuicao is { } semRedistribuicao
            ? Escolhida(situacao.Tipo, situacao.Regra, semRedistribuicao, false, caminho + "/semRedistribuicaoISS")
            : Escolhida(situacao.Tipo, situacao.Regra, par, true, caminho);
    }
}
