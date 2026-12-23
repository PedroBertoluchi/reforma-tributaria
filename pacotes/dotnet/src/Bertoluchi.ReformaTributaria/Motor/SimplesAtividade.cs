using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed partial class SimplesProcessamento
{
    private sealed record Atividade(string? Codigo, Linha? Linha, bool Admissivel);

    private string? CodigoDaAtividade()
    {
        if (SimplesTexto.Informado(_item.Atividade) is not { } texto)
        {
            return null;
        }

        var codigo = SimplesTexto.Aparar(texto);
        return _contexto.Vocabulario is not null && codigo.Length == 1 && codigo[0] is >= '0' and <= '9' ? "0" + codigo : codigo;
    }

    private Atividade AtividadeDoItem(Linha? receita)
    {
        if (CodigoDaAtividade() is not { } codigo)
        {
            return new Atividade(null, null, false);
        }

        var (catalogo, data) = (_contexto.Catalogo, _contexto.Data);
        var linha = SimplesCatalogo.Recente(catalogo.Dados.Todas("atividades").Where(a => a.S("cativsn") == codigo && a.Vigente(data)));
        var tipos = _contexto.Nucleo.Por("tiposDfe", SimplesTexto.Texto(_contexto.TpDoc));
        var admissivel = linha is not null && catalogo.Vigentes("tiposDfeAtividades", data)
            .Any(v => v.S("atsnId") == linha.S("id") && tipos.Any(t => t.S("id") == v.S("tpdfId") && t.Vigente(data)));
        if (admissivel && linha!.B("inNaoTributavel") && receita?.B("inVedadoNaoTributavel") == true)
        {
            Erro("VSN-023", "cAtivSN",
                $"O código de atividade '{codigo}' (Operações não Tributáveis) é incompatível com cClassTrib de tpRBSN={receita.S("cd")}.");
        }

        return new Atividade(codigo, linha, admissivel);
    }

    private JsonObject Resolucao(
        string? atividade,
        string? anexo,
        string? tipo,
        string? regra,
        DecimalExato? pIbs,
        DecimalExato? pCbs,
        string motivo,
        IReadOnlyList<string> avisos) => new()
        {
            ["numero"] = _item.Numero,
            ["cAtivSN"] = atividade,
            ["anexoAplicado"] = anexo,
            ["tipoAliquota"] = tipo,
            ["regraAliquota"] = regra,
            ["pIBSSN"] = pIbs?.TextoSimples(),
            ["pCBSSN"] = pCbs?.TextoSimples(),
            ["motivo"] = motivo,
            ["avisos"] = new JsonArray(avisos.Select(a => (JsonNode?)JsonValue.Create(a)).ToArray()),
        };

    private void ExigirDoAnexo(SimplesEscolha escolha, string codigo, string campo)
    {
        var anexo = escolha.Anexo ?? "null";
        var sem = escolha.Tipo == "SEM_REDISTRIBUICAO" && !escolha.SemAusente;
        var detalhe = escolha.Tipo == "PAR_UNICO"
            ? $"A alíquota {campo} do anexo {anexo} é exigida para o cálculo do item e não está na linha de alíquotas."
            : $"A alíquota {campo} do anexo {anexo} (par {(sem ? "sem" : "com")} redistribuição do ISS, regra {escolha.Regra ?? "null"}) é exigida para o cálculo do item e não está na linha de alíquotas.";
        NoPonteiro(codigo, $"#/aliquotasEfetivas/{escolha.Caminho ?? "null"}/{campo}", detalhe);
    }

    private (DecimalExato? PIbs, DecimalExato? PCbs, JsonObject? Resolucao) DaLinha(
        Atividade ativa, bool exigeCbs, bool exigeIbs, SimplesLinhas linhas)
    {
        var cativ = ativa.Codigo;
        if (ativa.Linha is not { } a)
        {
            return (null, null, Resolucao(cativ, null, null, null, null, null, "ATIVIDADE_DESCONHECIDA", []));
        }

        var fatos = new Dictionary<string, int>(_contexto.Fatos, StringComparer.Ordinal);
        var avisos = new List<string>();
        if (ativa.Admissivel)
        {
            var avaliacao = SimplesIss.Avaliar(_contexto.Vocabulario == "NFSE", a, _item, fatos);
            foreach (var (codigo, campo, detalhe) in avaliacao.Recusas)
            {
                Erro(codigo, campo, detalhe);
            }

            avisos = avaliacao.Avisos;
        }

        var escolha = linhas.Escolher(_contexto.Catalogo, _contexto.Data, a, ativa.Admissivel, fatos);
        if (escolha.Motivo == "FATOR_R_AUSENTE")
        {
            NoPonteiro("VSN-040", "#/aliquotasEfetivas/fatorR",
                $"O fatorR é exigido: a atividade {cativ ?? "null"} é sujeita ao fator \"r\" (Anexo III ou V).");
        }

        if (escolha.SemAusente)
        {
            avisos.Add($"Par sem redistribuição do ISS ausente no anexo {escolha.Anexo ?? "null"}; aplicado o par com redistribuição, igual quando o ISS não passa do teto.");
        }

        var pCbs = escolha.Par?.PCbs;
        var pIbs = escolha.Par?.PIbs;
        if (escolha.Caminho is not null)
        {
            if (exigeCbs && pCbs is null)
            {
                ExigirDoAnexo(escolha, "VSN-004", "pCBSSN");
            }

            if (exigeIbs && pIbs is null)
            {
                ExigirDoAnexo(escolha, "VSN-006", "pIBSSN");
            }
        }

        return (pIbs, pCbs, Resolucao(cativ, escolha.Anexo, escolha.Tipo, escolha.Regra, pIbs, pCbs, escolha.Motivo, avisos));
    }

    private JsonObject? Motivo(Atividade ativa)
    {
        var catalogo = _contexto.Catalogo;
        if (ativa.Codigo is not { } codigo)
        {
            return catalogo.Motivo("CATIVSN_AUSENTE");
        }

        if (ativa.Linha is null)
        {
            return catalogo.Motivo("CATIVSN_DESCONHECIDO", codigo);
        }

        var documento = _contexto.Sigla.Length > 0 ? _contexto.Sigla : "informado";
        return ativa.Admissivel
            ? null
            : catalogo.Motivo("CATIVSN_INADMISSIVEL_NO_DOCUMENTO", codigo, documento, SimplesTexto.Texto(_contexto.TpDoc));
    }
}
