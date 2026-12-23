namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record ParDeAliquotas(DecimalExato? Cbs, DecimalExato? Ibs)
{
    public static ParDeAliquotas Nenhuma { get; } = new(null, null);
}

internal sealed record AliquotasDoAnexo(ParDeAliquotas Par, ParDeAliquotas? SemRedistribuicao);

internal sealed class LinhaDeAliquotas
{
    private readonly Dictionary<string, AliquotasDoAnexo> _anexos;

    private LinhaDeAliquotas(bool? fatorR, bool impedimento, Dictionary<string, AliquotasDoAnexo> anexos)
    {
        FatorR = fatorR;
        Impedimento = impedimento;
        _anexos = anexos;
    }

    public bool? FatorR { get; }

    public bool Impedimento { get; }

    public static LinhaDeAliquotas? Ler(EfetivasInformadas efetivas, RecusasDaOperacao recusas)
    {
        var antes = recusas.Erros.Count;
        var anexos = efetivas.Anexos.ToDictionary(
            anexo => anexo.Numeral, anexo => LerAnexo(anexo, recusas), StringComparer.Ordinal);
        return recusas.Erros.Count == antes
            ? new LinhaDeAliquotas(efetivas.FatorR, efetivas.Impedimento, anexos)
            : null;
    }

    public static string Caminho(string numeral) => CamposDoSimples.PrefixoDoAnexo + numeral;

    public static string CaminhoSemRedistribuicao(string numeral) =>
        $"{Caminho(numeral)}/{CamposDoSimples.SemRedistribuicaoDoIss}";

    public AliquotasDoAnexo? DoAnexo(string numeral) => _anexos.GetValueOrDefault(numeral);

    private static AliquotasDoAnexo LerAnexo(AnexoInformado anexo, RecusasDaOperacao recusas)
    {
        var principal = LerPar(anexo.Par, Caminho(anexo.Numeral), recusas);
        var semRedistribuicao = anexo.SemRedistribuicao is { Vazio: false } par
            ? LerPar(par, CaminhoSemRedistribuicao(anexo.Numeral), recusas)
            : null;
        return new AliquotasDoAnexo(principal, semRedistribuicao);
    }

    private static ParDeAliquotas LerPar(ParInformado par, string caminho, RecusasDaOperacao recusas)
    {
        DecimalExato? LerAliquota(string? texto, string campo, string codigo)
        {
            if (Texto.Informado(texto) is not { } informado)
            {
                return null;
            }

            var lida = FormatoNumerico.Aliquota.Ler(informado, out var recusa);
            if (lida is null)
            {
                var ponteiro = $"#/{CamposDoSimples.AliquotasEfetivas}/{caminho}/{campo}";
                recusas.RecusarNoPonteiro(codigo, ponteiro, recusa);
            }

            return lida;
        }

        var cbs = LerAliquota(par.AliquotaCbs, CamposDoSimples.AliquotaDaCbs, FalhasDoSimples.CbsInvalida);
        var ibs = LerAliquota(par.AliquotaIbs, CamposDoSimples.AliquotaDoIbs, FalhasDoSimples.IbsInvalido);
        return new ParDeAliquotas(cbs, ibs);
    }
}
