(function (g) {
  const Real = g.Date;
  let desvio = 0;
  const agora = () => Real.now() + desvio;
  g.Date = new Proxy(Real, {
    construct: (alvo, a, novo) => Reflect.construct(alvo, a.length ? a : [agora()], novo),
    apply: () => new Real(agora()).toString(),
    get: (alvo, nome) => (nome === 'now' ? agora : alvo[nome]),
  });
  g.acertarRelogio = (iso) => { desvio = Real.parse(iso) - Real.now(); };
})(globalThis);
