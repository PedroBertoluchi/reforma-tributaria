using System.Text;

namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal static class MarcadorDaMemoria
{
    public const string Norma = "norma";
    public const string Tratamento = "tratamento";
    public const string BaseDeCalculo = "base_calculo";
    public const string AliquotaAdValorem = "aliquota_ad_valorem";
    public const string AliquotaAdRem = "aliquota_ad_rem";
    public const string Quantidade = "quantidade";
    public const string Unidade = "unidade";
    public const string PercentualDeReducao = "percentual_reducao";
    public const string PercentualDeDiferimento = "percentual_diferimento";
    public const string ValorDoDiferimento = "valor_diferimento";
    public const string AliquotaDeDesoneracao = "aliquota_desoneracao";
    public const string MontanteDeDesoneracao = "montante_desoneracao";
}

internal sealed class RedacaoDaMemoria(ContextoDaOperacao contexto)
{
    public string DoSeletivo(
        SeletivoInformado seletivo, TratamentoDoSeletivo doSeletivo, ValorSeletivo apurado) =>
        Redigir(doSeletivo.Classificacao, new Dictionary<string, string>(StringComparer.Ordinal)
        {
            [MarcadorDaMemoria.Tratamento] = doSeletivo.Tratamento.Descricao,
            [MarcadorDaMemoria.BaseDeCalculo] = TextoDoValor(apurado.Base),
            [MarcadorDaMemoria.AliquotaAdValorem] = TextoDaTaxa(apurado.AdValorem?.Percentual()),
            [MarcadorDaMemoria.AliquotaAdRem] = TextoDaTaxa(apurado.AdRem),
            [MarcadorDaMemoria.Quantidade] = seletivo.Quantidade?.TextoSimples() ?? "",
            [MarcadorDaMemoria.Unidade] = seletivo.Unidade ?? "",
        });

    public string DoTributo(ClassificacaoComTratamento aplicada, Parcela? parcela, ItemCalculavel item) =>
        Redigir(aplicada.Classificacao, new Dictionary<string, string>(StringComparer.Ordinal)
        {
            [MarcadorDaMemoria.Tratamento] = aplicada.Tratamento.Descricao,
            [MarcadorDaMemoria.BaseDeCalculo] = TextoDoValor(parcela?.Base ?? item.BaseCalculo ?? default),
            [MarcadorDaMemoria.AliquotaAdValorem] = TextoDaTaxa(parcela?.Aliquota),
            [MarcadorDaMemoria.AliquotaAdRem] = TextoDaTaxa(parcela?.Monofasica.Padrao?.Taxa),
            [MarcadorDaMemoria.Quantidade] = (item.Quantidade ?? DecimalExato.Um).TextoSimples(),
            [MarcadorDaMemoria.Unidade] = item.Unidade ?? "UN",
            [MarcadorDaMemoria.PercentualDeReducao] = TextoDaTaxa(parcela?.Reducao?.Percentual),
            [MarcadorDaMemoria.PercentualDeDiferimento] = TextoDaTaxa(parcela?.Diferimento?.Percentual),
            [MarcadorDaMemoria.ValorDoDiferimento] = TextoDoValor(parcela?.Diferimento?.Valor ?? default),
            [MarcadorDaMemoria.AliquotaDeDesoneracao] = TextoDaTaxa(null),
            [MarcadorDaMemoria.MontanteDeDesoneracao] = TextoDoValor(default),
        });

    private static string TextoDaTaxa(DecimalExato? taxa) => (taxa ?? default).Brasileiro(2, 4);

    private static string TextoDoValor(DecimalExato valor) => valor.Brasileiro(2, 2);

    private string Redigir(ClassificacaoTributaria classificacao, Dictionary<string, string> valores)
    {
        var id = classificacao.Id;
        var fundamentacao = contexto.Tabelas.Fundamentacoes.Vigente(id, contexto.Data)
            ?? throw contexto.Tabelas.Erro("FundamentacaoClassificacaoNaoEncontrada", id, contexto.Data);
        var modelo = classificacao.MemoriaDeCalculo;
        if (string.IsNullOrWhiteSpace(modelo))
        {
            return "Texto de memória de cálculo não encontrado";
        }

        var memoria = new StringBuilder();
        var resto = 0;
        while (true)
        {
            var abre = modelo.IndexOf('[', resto);
            var fecha = abre < 0 ? -1 : modelo.IndexOf(']', abre + 1);
            if (fecha < 0)
            {
                break;
            }

            var nome = modelo[(abre + 1)..fecha];
            memoria.Append(modelo, resto, abre - resto);
            var texto = nome == MarcadorDaMemoria.Norma
                ? fundamentacao.TextoCurto
                : valores.GetValueOrDefault(nome, "");
            memoria.Append(texto);
            resto = fecha + 1;
        }

        return memoria.Append(modelo, resto, modelo.Length - resto).ToString();
    }
}
