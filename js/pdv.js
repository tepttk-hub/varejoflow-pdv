/**
 * VarejoFlow PDV — Motor de Frente de Caixa, Cupom e Cálculo de Troco
 */
(function (global) {
  function calculateCartTotals(cartItems, discountPct) {
    const subtotal = cartItems.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
    const costTotal = cartItems.reduce((sum, item) => sum + item.unitCost * item.qty, 0);
    const pct = Math.max(0, Math.min(50, Number(discountPct) || 0));
    const discountValue = subtotal * (pct / 100);
    const total = Math.max(0, subtotal - discountValue);
    return { subtotal, costTotal, discountPct: pct, discountValue, total };
  }

  function buildReceiptText(sale, cashReceived) {
    const fmt = global.VFStore.formatBRL;
    const lines = [
      "====================================",
      "         VAREJOFLOW PDV ERP         ",
      "   Volta Redonda - RJ | Cupom Demo  ",
      "====================================",
      `CUPOM: ${sale.id}`,
      `DATA : ${global.VFStore.formatDateTime(sale.createdAt)}`,
      `SYNC : ${sale.synced ? "ONLINE (ERP)" : "FILA OFFLINE (BRIDGE)"}`,
      "------------------------------------",
      "QTD  ITEM                     TOTAL "
    ];

    sale.items.forEach((item) => {
      const name = item.name.slice(0, 20).padEnd(20, " ");
      const qty = String(item.qty).padStart(2, " ");
      const lineTotal = fmt(item.unitPrice * item.qty).padStart(10, " ");
      lines.push(`${qty}x  ${name} ${lineTotal}`);
    });

    lines.push("------------------------------------");
    lines.push(`SUBTOTAL: ${fmt(sale.subtotal).padStart(26, " ")}`);
    if (sale.discountPct > 0) {
      lines.push(`DESCONTO (${sale.discountPct}%): ${fmt(sale.subtotal - sale.total).padStart(20, " ")}`);
    }
    lines.push(`TOTAL   : ${fmt(sale.total).padStart(26, " ")}`);
    lines.push(`PGTO    : ${sale.paymentMethod.padStart(26, " ")}`);

    if (sale.paymentMethod === "Dinheiro" && Number(cashReceived) > 0) {
      const troco = Math.max(0, Number(cashReceived) - sale.total);
      lines.push(`RECEBIDO: ${fmt(cashReceived).padStart(26, " ")}`);
      lines.push(`TROCO   : ${fmt(troco).padStart(26, " ")}`);
    }

    lines.push("====================================");
    lines.push("  Obrigado pela preferencia!        ");
    lines.push("  DOCUMENTO SEM VALOR FISCAL        ");
    lines.push("====================================");
    return lines.join("\n");
  }

  global.VFPDV = {
    calculateCartTotals,
    buildReceiptText
  };
})(window);
