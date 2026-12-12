/**
 * VarejoFlow ERP — Regras de Negócio (Fiscal, Curva ABC, Produção, DRE, NFC-e)
 */
(function (global) {
  const FISCAL_REF = {
    "789003": { ncm: "10063021", cfop: "5102", csosn: "102", icms: 12 },
    "789005": { ncm: "20091900", cfop: "5101", csosn: "102", icms: 18 },
    "789006": { ncm: "85444200", cfop: "5102", csosn: "102", icms: 18 }
  };

  function auditProductFiscal(p) {
    const issues = [];
    if (!/^\d{8}$/.test(String(p.ncm || ""))) issues.push("NCM inválido (exige 8 dígitos)");
    if (!/^(5101|5102|5405)$/.test(String(p.cfop || ""))) issues.push("CFOP ausente ou divergente");
    if (!/^(102|400|500)$/.test(String(p.csosn || ""))) issues.push("CSOSN obrigatório no Simples");
    return issues;
  }

  function sanitizeCatalog(products) {
    let fixed = 0;
    products.forEach((p) => {
      const issues = auditProductFiscal(p);
      if (issues.length) {
        const ref = FISCAL_REF[p.sku];
        p.ncm = ref ? ref.ncm : (/^\d{8}$/.test(p.ncm || "") ? p.ncm : "21069090");
        p.cfop = ref ? ref.cfop : (p.type === "fabricado" ? "5101" : "5102");
        p.csosn = ref ? ref.csosn : "102";
        if (ref) p.icms = ref.icms;
        fixed++;
      }
    });
    return fixed;
  }

  function computeABCCurve(products, sales) {
    const revMap = new Map();
    let totalRev = 0;
    sales.forEach((s) => {
      s.items.forEach((it) => {
        const v = it.qty * it.unitPrice;
        totalRev += v;
        revMap.set(it.productId, (revMap.get(it.productId) || 0) + v);
      });
    });

    const ranked = products
      .map((p) => ({ id: p.id, rev: revMap.get(p.id) || 0 }))
      .sort((a, b) => b.rev - a.rev);

    const abc = {};
    let accum = 0;
    ranked.forEach((r) => {
      if (totalRev === 0 || r.rev === 0) {
        abc[r.id] = "C";
        return;
      }
      accum += r.rev;
      const pct = (accum / totalRev) * 100;
      abc[r.id] = pct <= 70 ? "A" : pct <= 90 ? "B" : "C";
    });
    return abc;
  }

  function computeDRE(state) {
    const grossRevenue = state.sales.reduce((s, v) => s + v.subtotal, 0);
    const discounts = state.sales.reduce((s, v) => s + (v.subtotal - v.total), 0);
    const netRevenue = state.sales.reduce((s, v) => s + v.total, 0);
    const cmv = state.sales.reduce((s, v) => s + v.costTotal, 0);
    const grossProfit = netRevenue - cmv;
    const paidExpenses = state.bills
      .filter((b) => b.type === "pagar" && b.status === "pago")
      .reduce((s, b) => s + b.amount, 0);
    const netProfit = grossProfit - paidExpenses;

    // Saldo da gaveta (abertura + vendas em dinheiro + suprimentos - sangrias)
    const cashSales = state.sales
      .filter((s) => s.paymentMethod === "Dinheiro")
      .reduce((sum, s) => sum + s.total, 0);
    const cashOps = state.cashMovements.reduce(
      (sum, m) => sum + (m.type === "suprimento" ? m.amount : -m.amount),
      0
    );
    const drawerBalance = state.drawerOpening + cashSales + cashOps;

    return {
      grossRevenue,
      discounts,
      netRevenue,
      cmv,
      grossProfit,
      marginPct: netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0,
      paidExpenses,
      netProfit,
      drawerBalance
    };
  }

  function buildNFCeText(sale, cashReceived) {
    const fmt = global.ERPStore.formatBRL;
    const approxTax = sale.total * 0.145;
    const branchLabel = sale.branch === "matriz" ? "01-MATRIZ VOLTA REDONDA/RJ" : "02-FILIAL BARRA MANSA/RJ";
    const lines = [
      "==========================================",
      "       VAREJOFLOW COMERCIO LTDA           ",
      `  UNIDADE: ${branchLabel}`,
      "  CNPJ: 09.876.543/0001-99  IE: 87654321  ",
      "------------------------------------------",
      "   DANFE NFC-e - Documento Auxiliar de    ",
      "    Nota Fiscal de Consumidor Eletronica  ",
      "------------------------------------------",
      `CUPOM  : ${sale.id}  ORIGEM: ${sale.origin}`,
      `EMISSAO: ${global.ERPStore.formatDT(sale.createdAt)}`,
      `STATUS : ${sale.synced ? "AUTORIZADA (SEFAZ SIMULADO)" : "EM CONTINGENCIA OFFLINE (BRIDGE)"}`,
      "------------------------------------------",
      "QTD  DESCRICAO                  VALOR     "
    ];

    sale.items.forEach((it) => {
      const desc = it.name.slice(0, 24).padEnd(24, " ");
      const q = String(it.qty).padStart(2, " ");
      const v = fmt(it.qty * it.unitPrice).padStart(10, " ");
      lines.push(`${q}x  ${desc} ${v}`);
    });

    lines.push("------------------------------------------");
    lines.push(`SUBTOTAL  : ${fmt(sale.subtotal).padStart(30, " ")}`);
    if (sale.discountPct > 0) {
      lines.push(`DESCONTO  : ${fmt(sale.subtotal - sale.total).padStart(30, " ")}`);
    }
    lines.push(`TOTAL     : ${fmt(sale.total).padStart(30, " ")}`);
    lines.push(`PAGAMENTO : ${sale.paymentMethod.padStart(30, " ")}`);
    if (sale.paymentMethod === "Dinheiro" && Number(cashReceived) > 0) {
      lines.push(`RECEBIDO  : ${fmt(cashReceived).padStart(30, " ")}`);
      lines.push(`TROCO     : ${fmt(Math.max(0, Number(cashReceived) - sale.total)).padStart(30, " ")}`);
    }
    lines.push("------------------------------------------");
    lines.push(`Trib. aprox. (Lei 12.741/12): ${fmt(approxTax)}`);
    lines.push("CHAVE DE ACESSO:");
    lines.push(sale.accessKey.replace(/(.{4})/g, "$1 ").trim());
    lines.push("==========================================");
    return lines.join("\n");
  }

  global.ERPModules = {
    auditProductFiscal,
    sanitizeCatalog,
    computeABCCurve,
    computeDRE,
    buildNFCeText
  };
})(window);
