namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal static class ContaFiscal
{
    public static DecimalExato Fracao(this DecimalExato valor) => valor.MoverPontoEsquerda(2);

    public static DecimalExato Percentual(this DecimalExato valor) => valor.MoverPontoDireita(2);

    public static DecimalExato Fiscal(this DecimalExato valor) => valor.ComEscala(2);

    public static DecimalExato Publicar(this DecimalExato valor) => valor.Percentual().ComEscala(4).Fracao();

    public static bool Igual(this DecimalExato valor, DecimalExato outro) => valor.CompareTo(outro) == 0;
}
