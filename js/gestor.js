/**
 * VarejoFlow PDV — Painel Gestor (KPIs e Gráficos de Desempenho)
 */
(function (global) {
  function computeKPIs(products, sales) {
    const revenue = sales.reduce((s, v) => s + v.total, 0);
    const cost = sales.reduce((s, v) => s + v.costTotal, 0);
    const profit = revenue - cost;
    const marginPct = revenue > 0 ? (profit / revenue) * 100 : 0;
    const ticketAvg = sales.length > 0 ? revenue / sales.length : 0;
    const lowStockProducts = products.filter((p) => p.stock <= p.minStock);

    return {
      revenue,
      profit,
      marginPct,
      ticketAvg,
      salesCount: sales.length,
      lowStockCount: lowStockProducts.length
    };
  }

  function computePaymentBreakdown(sales) {
    const map = new Map();
    let total = 0;
    sales.forEach((s) => {
      total += s.total;
      map.set(s.paymentMethod, (map.get(s.paymentMethod) || 0) + s.total);
    });
    return Array.from(map.entries())
      .map(([method, amount]) => ({
        label: method,
        amount,
        pct: total > 0 ? (amount / total) * 100 : 0
      }))
      .sort((a, b) => b.amount - a.amount);
  }

  function computeTopProducts(sales) {
    const map = new Map();
    sales.forEach((s) => {
      s.items.forEach((it) => {
        const cur = map.get(it.name) || { qty: 0, revenue: 0 };
        cur.qty += it.qty;
        cur.revenue += it.qty * it.unitPrice;
        map.set(it.name, cur);
      });
    });
    return Array.from(map.entries())
      .map(([name, data]) => ({ name, qty: data.qty, revenue: data.revenue }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }

  function renderHorizontalBars(container, rows, valueFormatter) {
    if (!rows.length) {
      container.innerHTML = `<p style="color:var(--muted); font-size:0.85rem;">Nenhuma venda registrada ainda.</p>`;
      return;
    }
    const max = Math.max(...rows.map((r) => r.value), 1);
    container.innerHTML = rows
      .map((r) => {
        const w = Math.max(4, Math.round((r.value / max) * 100));
        return `
          <div class="bar-row">
            <div class="bar-meta">
              <span>${r.label}</span>
              <strong>${valueFormatter(r)}</strong>
            </div>
            <div class="bar-track">
              <div class="bar-fill" style="width:${w}%"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  global.VFGestor = {
    computeKPIs,
    computePaymentBreakdown,
    computeTopProducts,
    renderHorizontalBars
  };
})(window);
