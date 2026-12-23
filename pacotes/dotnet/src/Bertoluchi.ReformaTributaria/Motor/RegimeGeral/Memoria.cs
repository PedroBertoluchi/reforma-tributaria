using System.Text;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed partial class Calculo
{
    private string Memoria(Linha classificacao, Dictionary<string, string> valores)
    {
        var id = classificacao.S("id");
        var fundamento = _base.Vigente("fundamentacoes", id, _data)
            ?? throw _base.Erro("FundamentacaoClassificacaoNaoEncontrada", "MESSAGE", id, _data);
        var texto = classificacao.S("memoriaCalculo");
        if (Vazio(texto))
        {
            return "Texto de memória de cálculo não encontrado";
        }

        var saida = new StringBuilder();
        var resto = 0;
        while (true)
        {
            var abre = texto.IndexOf('[', resto);
            var fecha = abre < 0 ? -1 : texto.IndexOf(']', abre + 1);
            if (fecha < 0)
            {
                break;
            }

            var nome = texto[(abre + 1)..fecha];
            saida.Append(texto, resto, abre - resto);
            saida.Append(nome == "norma" ? fundamento.S("textoCurto") : valores.GetValueOrDefault(nome, ""));
            resto = fecha + 1;
        }

        return saida.Append(texto, resto, texto.Length - resto).ToString();
    }

    private static string Taxa(DecimalExato? v) => (v ?? default).Brasileiro(2, 4);

    private static string Valor(DecimalExato v) => v.Brasileiro(2, 2);

    private string MemoriaDoSeletivo(Seletivo item, DoSeletivo seletivo, ValorSeletivo r) =>
        Memoria(seletivo.Classificacao, new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["tratamento"] = seletivo.Tratamento.S("descricao"),
            ["base_calculo"] = Valor(r.Base),
            ["aliquota_ad_valorem"] = Taxa(r.AdValorem?.Percentual()),
            ["aliquota_ad_rem"] = Taxa(r.AdRem),
            ["quantidade"] = item.Quantidade?.TextoSimples() ?? "",
            ["unidade"] = item.Unidade ?? "",
        });

    private string MemoriaDoTributo(Linha c, Linha t, Parcela? p, Item item) =>
        Memoria(c, new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["tratamento"] = t.S("descricao"),
            ["base_calculo"] = Valor(p?.Base ?? item.BaseCalculo ?? default),
            ["aliquota_ad_valorem"] = Taxa(p?.Aliquota),
            ["aliquota_ad_rem"] = Taxa(p?.Mono.Padrao?.Taxa),
            ["quantidade"] = (item.Quantidade ?? Decimais.Um).TextoSimples(),
            ["unidade"] = item.Unidade ?? "UN",
            ["percentual_reducao"] = Taxa(p?.Reducao?.Reducao),
            ["percentual_diferimento"] = Taxa(p?.Diferimento?.Percentual),
            ["valor_diferimento"] = Valor(p?.Diferimento?.Valor ?? default),
            ["aliquota_desoneracao"] = Taxa(null),
            ["montante_desoneracao"] = Valor(default),
        });
}
