/**
 * VarejoFlow ERP — Controlador Principal dos 7 Módulos
 */
(function () {
  const Store = window.ERPStore;
  const Mod = window.ERPModules;

  let state = Store.loadState();
  let cart = [];
  let paymentMethod = "Pix";
  let activeTableId = null;

  const VIEW_META = {
    pdv: ["Frente de Caixa (PDV)", "Caixa CX-01 Aberto · Emissão NFC-e"],
    gourmet: ["Gourmet & Delivery", "Mapa de mesas, comandas por setor (Cozinha/Bar) e fila iFood"],
    estoque: ["Estoque Multi-Filial", "Consulta cruzada Matriz/Filial, Curva ABC e transferências"],
    producao: ["Produção & Ficha Técnica", "Ordens de Produção (OP) com baixa automática de insumos"],
    fiscal: ["Saneamento Fiscal", "Auditoria automática de NCM, CFOP, CSOSN e ICMS"],
    gestor: ["Financeiro & DRE", "DRE gerencial, fluxo de caixa, contas a pagar/receber e histórico"],
    bridge: ["Bridge (Sync Filiais)", "Contingência offline e replicação de dados para a Matriz"]
  };

  function esc(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function toast(msg, type = "") {
    const area = document.getElementById("toast-area");
    const div = document.createElement("div");
    div.className = `toast ${type}`;
    div.textContent = msg;
    area.appendChild(div);
    setTimeout(() => div.remove(), 3200);
  }

  function switchTab(tab) {
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `tab-${tab}`));
    const [t, s] = VIEW_META[tab] || VIEW_META.pdv;
    document.getElementById("view-title").textContent = t;
    document.getElementById("view-subtitle").textContent = s;
  }

  function logBridge(level, msg) {
    state.bridgeLogs.push({ time: Store.nowISO(), level, msg });
  }

  function registerSale({ origin, items, discountPct = 0, payMethod = "Pix", cashReceived = 0 }) {
    const branch = state.activeBranch;
    const subtotal = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
    const costTotal = items.reduce((s, i) => s + i.unitCost * i.qty, 0);
    const total = Math.max(0, subtotal * (1 - (Number(discountPct) || 0) / 100));
    const seq = 1001 + state.sales.length;

    const sale = {
      id: `NFCE-${seq}`,
      origin,
      branch,
      createdAt: Store.nowISO(),
      paymentMethod: payMethod,
      discountPct: Number(discountPct) || 0,
      subtotal,
      total,
      costTotal,
      synced: !state.isOffline,
      accessKey: Store.generateAccessKey(seq),
      items: items.map((i) => ({ ...i }))
    };

    // Baixa de estoque na filial ativa
    items.forEach((it) => {
      const p = state.products.find((x) => x.id === it.productId);
      if (p) p.stock[branch] = Math.max(0, (p.stock[branch] || 0) - it.qty);
    });

    state.sales.push(sale);
    if (state.isOffline) {
      state.bridgeQueue.push({ type: "VENDA", refId: sale.id, branch, createdAt: sale.createdAt });
      logBridge("warn", `${sale.id} (${origin}) enfileirado em contingência OFFLINE.`);
      toast(`${sale.id} gravado na fila offline (Bridge).`, "warn");
    } else {
      state.lastSync = sale.createdAt;
      logBridge("ok", `${sale.id} (${origin}) autorizado e sincronizado com Matriz.`);
      toast(`${sale.id} finalizado com sucesso.`, "ok");
    }

    Store.saveState(state);
    renderAll();
    openReceipt(sale, cashReceived);
    return sale;
  }

  /* ==================== RENDER: PDV ==================== */
  function renderPDV() {
    const branch = state.activeBranch;
    const catSel = document.getElementById("pdv-cat-filter");
    const curCat = catSel.value;
    const sellable = state.products.filter((p) => p.type !== "insumo");
    const cats = [...new Set(sellable.map((p) => p.category))].sort();
    catSel.innerHTML = `<option value="all">Todas categorias</option>` + cats.map((c) => `<option>${esc(c)}</option>`).join("");
    if (cats.includes(curCat)) catSel.value = curCat;

    const q = document.getElementById("pdv-search").value.trim().toLowerCase();
    const list = sellable.filter((p) => {
      if (catSel.value !== "all" && p.category !== catSel.value) return false;
      if (q && !`${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q)) return false;
      return true;
    });

    document.getElementById("pdv-grid").innerHTML = list.length
      ? list.map((p) => {
          const qty = p.stock[branch] || 0;
          const cls = qty <= 0 ? "text-danger" : qty <= p.minStock ? "text-warn" : "muted";
          return `
            <button type="button" class="sku-card" data-add="${esc(p.id)}" ${qty <= 0 ? "disabled" : ""}>
              <div class="sku-top"><span class="mono">${esc(p.sku)}</span><span>${esc(p.category)}</span></div>
              <div class="sku-name">${esc(p.name)}</div>
              <div class="sku-foot">
                <span class="sku-price">${Store.formatBRL(p.price)}</span>
                <span class="small ${cls}">${qty <= 0 ? "Zerado" : qty + " un."}</span>
              </div>
            </button>`;
        }).join("")
      : `<div class="empty-box">Nenhum produto encontrado.</div>`;

    const cartEl = document.getElementById("pdv-cart-list");
    const count = cart.reduce((s, i) => s + i.qty, 0);
    document.getElementById("pdv-item-count").textContent = `${count} ${count === 1 ? "item" : "itens"} · CX-01`;

    cartEl.innerHTML = cart.length
      ? cart.map((i) => `
          <div class="cart-line">
            <div>
              <div style="font-weight:600; font-size:12.5px;">${esc(i.name)}</div>
              <div class="small muted">${Store.formatBRL(i.unitPrice)} × ${i.qty} = <strong>${Store.formatBRL(i.unitPrice * i.qty)}</strong></div>
            </div>
            <div class="qty-grp">
              <button type="button" class="qty-btn" data-dec="${esc(i.productId)}">-</button>
              <span class="mono">${i.qty}</span>
              <button type="button" class="qty-btn" data-inc="${esc(i.productId)}">+</button>
            </div>
          </div>`).join("")
      : `<div class="empty-box">Selecione produtos ao lado para montar o cupom.</div>`;

    const sub = cart.reduce((s, i) => s + i.unitPrice * i.qty, 0);
    const disc = Math.max(0, Math.min(50, Number(document.getElementById("pdv-discount").value) || 0));
    const tot = sub * (1 - disc / 100);
    document.getElementById("pdv-subtotal").textContent = Store.formatBRL(sub);
    document.getElementById("pdv-total").textContent = Store.formatBRL(tot);
    document.getElementById("btn-finish-sale").disabled = cart.length === 0;
    const cashIn = parseFloat(document.getElementById("pdv-cash-in").value) || 0;
    document.getElementById("pdv-change").textContent = Store.formatBRL(Math.max(0, cashIn - tot));
  }

  /* ==================== RENDER: GOURMET & DELIVERY ==================== */
  function renderGourmet() {
    const activeTables = state.tables.filter((t) => t.items.length > 0).length;
    const openDeliveries = state.deliveries.filter((d) => d.status !== "Concluído").length;
    const badge = document.getElementById("badge-gourmet");
    badge.textContent = activeTables + openDeliveries;
    badge.classList.toggle("hidden", activeTables + openDeliveries === 0);

    document.getElementById("tables-grid").innerHTML = state.tables
      .map((t) => {
        const occupied = t.items.length > 0;
        const sum = t.items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
        return `
          <button type="button" class="table-card ${occupied ? "occupied" : ""}" data-open-table="${t.id}">
            <div class="row-between">
              <strong>${esc(t.name)}</strong>
              <span class="tag ${occupied ? "tag-info" : "tag-ok"}">${occupied ? "Ocupada" : "Livre"}</span>
            </div>
            <div class="small muted">${occupied ? `${t.items.length} item(ns) na comanda` : "Disponível"}</div>
            <strong class="mono">${Store.formatBRL(sum)}</strong>
          </button>`;
      }).join("");

    document.getElementById("delivery-list").innerHTML = state.deliveries
      .map((d) => {
        const nextMap = { "Novo": "Em Preparo", "Em Preparo": "Saiu p/ Entrega", "Saiu p/ Entrega": "Concluído" };
        const nextStatus = nextMap[d.status];
        const tagCls = d.status === "Concluído" ? "tag-ok" : d.status === "Novo" ? "tag-warn" : "tag-info";
        return `
          <div class="order-card">
            <div class="row-between">
              <strong class="mono">${esc(d.id)} · ${esc(d.channel)}</strong>
              <span class="tag ${tagCls}">${esc(d.status)}</span>
            </div>
            <div class="small"><strong>${esc(d.customer)}</strong> — ${esc(d.address)}</div>
            <div class="small muted">${d.items.map((i) => `${i.qty}x ${i.name}`).join(", ")}</div>
            <div class="row-between" style="margin-top:4px;">
              <strong class="mono">${Store.formatBRL(d.total)}</strong>
              ${nextStatus ? `<button class="act-btn" data-advance-del="${esc(d.id)}">Avançar para: ${nextStatus}</button>` : `<span class="small text-ok">Faturado</span>`}
            </div>
          </div>`;
      }).join("");
  }

  /* ==================== RENDER: ESTOQUE MULTI-FILIAL ==================== */
  function renderStock() {
    const q = document.getElementById("stock-search").value.trim().toLowerCase();
    const abc = Mod.computeABCCurve(state.products, state.sales);
    const lowCount = state.products.filter((p) => (p.stock[state.activeBranch] || 0) <= p.minStock).length;
    const badge = document.getElementById("badge-low-stock");
    badge.textContent = lowCount;
    badge.classList.toggle("hidden", lowCount === 0);

    const rows = state.products.filter((p) => !q || `${p.sku} ${p.name} ${p.category} ${p.ncm}`.toLowerCase().includes(q));
    document.getElementById("stock-tbody").innerHTML = rows
      .map((p) => {
        const margin = p.price > 0 ? ((p.price - p.cost) / p.price) * 100 : 0;
        const s1 = p.stock.matriz || 0;
        const s2 = p.stock.filial2 || 0;
        const c1 = s1 <= p.minStock ? "tag-warn" : "tag-ok";
        const c2 = s2 <= p.minStock ? "tag-warn" : "tag-ok";
        const curva = abc[p.id] || "C";
        const curvaCls = curva === "A" ? "tag-info" : curva === "B" ? "tag-ok" : "tag-warn";
        return `
          <tr>
            <td class="mono">${esc(p.sku)}</td>
            <td><strong>${esc(p.name)}</strong><div class="small muted">${esc(p.category)}</div></td>
            <td><span class="tag tag-info">${esc(p.type)}</span></td>
            <td class="mono">${esc(p.ncm || "—")}</td>
            <td class="num">${Store.formatBRL(p.cost)}</td>
            <td class="num">${p.price > 0 ? Store.formatBRL(p.price) : "—"}</td>
            <td class="num">${p.price > 0 ? margin.toFixed(0) + "%" : "—"}</td>
            <td class="center"><span class="tag ${curvaCls}">${curva}</span></td>
            <td class="num"><span class="tag ${c1}">${s1}</span></td>
            <td class="num"><span class="tag ${c2}">${s2}</span></td>
            <td class="num"><button class="act-btn" data-edit-prod="${esc(p.id)}">Editar</button></td>
          </tr>`;
      }).join("");
  }

  /* ==================== RENDER: PRODUÇÃO & BOM ==================== */
  function renderProduction() {
    const branch = state.activeBranch;
    document.getElementById("bom-list").innerHTML = state.recipes
      .map((r) => {
        let unitCost = 0;
        const ingHTML = r.ingredients.map((ing) => {
          const p = state.products.find((x) => x.id === ing.productId);
          if (!p) return "";
          unitCost += p.cost * ing.qty;
          const avail = p.stock[branch] || 0;
          return `<div class="row-between small"><span>${ing.qty}x ${esc(p.name)}</span><span class="mono muted">Disp: ${avail}</span></div>`;
        }).join("");

        return `
          <div class="order-card">
            <div class="row-between">
              <strong>${esc(r.name)}</strong>
              <span class="mono small">Custo ficha: ${Store.formatBRL(unitCost)}</span>
            </div>
            ${ingHTML}
            <div class="row-between" style="margin-top:6px;">
              <input type="number" class="field field-num" min="1" max="50" value="5" id="op-qty-${esc(r.id)}" />
              <button class="btn btn-primary btn-xs" data-run-op="${esc(r.id)}">Produzir Lote (Emitir OP)</button>
            </div>
          </div>`;
      }).join("");

    document.getElementById("op-tbody").innerHTML = [...state.productionOrders]
      .reverse()
      .map((op) => `
        <tr>
          <td class="mono"><strong>${esc(op.id)}</strong></td>
          <td>${esc(op.productName)}</td>
          <td class="num">${op.qty}</td>
          <td class="num">${Store.formatBRL(op.unitCost)}</td>
          <td>${op.branch === "matriz" ? "Matriz (VR)" : "Filial 02"}</td>
          <td><span class="tag tag-ok">${esc(op.status)}</span></td>
        </tr>`).join("");
  }

  /* ==================== RENDER: SANEAMENTO FISCAL ==================== */
  function renderFiscal() {
    let issuesTotal = 0;
    const rows = state.products.map((p) => {
      const issues = Mod.auditProductFiscal(p);
      if (issues.length) issuesTotal++;
      const statusHtml = issues.length
        ? `<span class="tag tag-warn">${esc(issues.join(" · "))}</span>`
        : `<span class="tag tag-ok">Conforme</span>`;
      return `
        <tr>
          <td class="mono">${esc(p.sku)}</td>
          <td><strong>${esc(p.name)}</strong></td>
          <td class="mono">${esc(p.ncm || "VAZIO")}</td>
          <td class="mono">${esc(p.cfop || "VAZIO")}</td>
          <td class="mono">${esc(p.csosn || "VAZIO")}</td>
          <td class="num">${p.icms}%</td>
          <td>${statusHtml}</td>
        </tr>`;
    }).join("");

    const okPct = state.products.length ? Math.round(((state.products.length - issuesTotal) / state.products.length) * 100) : 100;
    document.getElementById("fiscal-score").textContent = `${okPct}%`;
    document.getElementById("fiscal-issues-count").textContent = issuesTotal;
    document.getElementById("fiscal-tbody").innerHTML = rows;

    const badge = document.getElementById("badge-fiscal");
    badge.textContent = issuesTotal;
    badge.classList.toggle("hidden", issuesTotal === 0);
  }

  /* ==================== RENDER: FINANCEIRO & DRE ==================== */
  function renderGestor() {
    const dre = Mod.computeDRE(state);
    document.getElementById("kpi-rev").textContent = Store.formatBRL(dre.netRevenue);
    document.getElementById("kpi-sales-n").textContent = `${state.sales.length} cupons emitidos`;
    document.getElementById("kpi-gross").textContent = Store.formatBRL(dre.grossProfit);
    document.getElementById("kpi-margin").textContent = `${dre.marginPct.toFixed(1)}% sobre receita`;
    document.getElementById("kpi-drawer").textContent = Store.formatBRL(dre.drawerBalance);
    document.getElementById("kpi-net").textContent = Store.formatBRL(dre.netProfit);
    document.getElementById("kpi-net").className = `kpi-num mono ${dre.netProfit >= 0 ? "text-ok" : "text-danger"}`;

    document.getElementById("dre-table").innerHTML = `
      <div class="dre-row"><span>(+) Receita Bruta de Vendas</span><strong class="mono">${Store.formatBRL(dre.grossRevenue)}</strong></div>
      <div class="dre-row negative"><span>(-) Descontos Concedidos</span><strong class="mono">- ${Store.formatBRL(dre.discounts)}</strong></div>
      <div class="dre-row highlight"><span>(=) Receita Líquida</span><strong class="mono">${Store.formatBRL(dre.netRevenue)}</strong></div>
      <div class="dre-row negative"><span>(-) CMV (Custo da Mercadoria Vendida)</span><strong class="mono">- ${Store.formatBRL(dre.cmv)}</strong></div>
      <div class="dre-row highlight"><span>(=) Lucro Bruto</span><strong class="mono">${Store.formatBRL(dre.grossProfit)}</strong></div>
      <div class="dre-row negative"><span>(-) Despesas Operacionais Pagas</span><strong class="mono">- ${Store.formatBRL(dre.paidExpenses)}</strong></div>
      <div class="dre-row highlight"><span>(=) Resultado Líquido do Período</span><strong class="mono">${Store.formatBRL(dre.netProfit)}</strong></div>
    `;

    // Pagamentos
    const payMap = new Map();
    state.sales.forEach((s) => payMap.set(s.paymentMethod, (payMap.get(s.paymentMethod) || 0) + s.total));
    const payArr = Array.from(payMap.entries()).sort((a, b) => b[1] - a[1]);
    const maxPay = Math.max(...payArr.map((x) => x[1]), 1);
    document.getElementById("gestor-bars").innerHTML = payArr.length
      ? payArr.map(([m, val]) => `
          <div class="bar-item">
            <div class="row-between"><span>${esc(m)}</span><strong class="mono">${Store.formatBRL(val)}</strong></div>
            <div class="bar-bg"><div class="bar-val" style="width:${Math.max(5, Math.round((val / maxPay) * 100))}%"></div></div>
          </div>`).join("")
      : `<div class="empty-box">Sem vendas no período.</div>`;

    // Contas
    document.getElementById("bills-tbody").innerHTML = state.bills
      .map((b) => `
        <tr>
          <td><strong>${esc(b.desc)}</strong></td>
          <td><span class="tag ${b.type === "pagar" ? "tag-danger" : "tag-ok"}">${b.type === "pagar" ? "Pagar" : "Receber"}</span></td>
          <td class="mono">${esc(b.due)}</td>
          <td class="num">${Store.formatBRL(b.amount)}</td>
          <td><span class="tag ${b.status === "pago" ? "tag-ok" : "tag-warn"}">${b.status === "pago" ? "Liquidado" : "Em aberto"}</span></td>
          <td class="num">${b.status === "aberto" ? `<button class="act-btn" data-pay-bill="${esc(b.id)}">Baixar</button>` : "—"}</td>
        </tr>`).join("");

    // Histórico NFC-e
    document.getElementById("sales-tbody").innerHTML = [...state.sales]
      .reverse()
      .map((s) => `
        <tr>
          <td class="mono"><strong>${esc(s.id)}</strong></td>
          <td>${esc(s.origin)}</td>
          <td>${esc(s.paymentMethod)}</td>
          <td><span class="tag ${s.synced ? "tag-ok" : "tag-warn"}">${s.synced ? "Online" : "Offline"}</span></td>
          <td class="num"><strong>${Store.formatBRL(s.total)}</strong></td>
          <td class="num"><button class="act-btn" data-nfce="${esc(s.id)}">Ver</button></td>
        </tr>`).join("");
  }

  /* ==================== RENDER: BRIDGE ==================== */
  function renderBridge() {
    const pending = state.bridgeQueue.length;
    document.getElementById("sidebar-conn-box").classList.toggle("offline", state.isOffline);
    document.getElementById("sidebar-dot").className = `dot ${state.isOffline ? "dot-warn" : "dot-ok"}`;
    document.getElementById("sidebar-conn-label").textContent = state.isOffline ? "Bridge Offline" : "Bridge Online";
    document.getElementById("btn-toggle-conn").textContent = state.isOffline ? "Restaurar link online" : "Simular queda de link";

    document.getElementById("top-sync-count").textContent = pending;
    document.getElementById("btn-top-sync").classList.toggle("hidden", pending === 0);
    const b = document.getElementById("badge-bridge");
    b.textContent = pending;
    b.classList.toggle("hidden", pending === 0);

    document.getElementById("bridge-state-val").textContent = state.isOffline ? "OFFLINE (FILA)" : "ONLINE";
    document.getElementById("bridge-pending-val").textContent = pending;
    document.getElementById("bridge-last-val").textContent = Store.formatDT(state.lastSync);
    document.getElementById("bridge-log-list").innerHTML = [...state.bridgeLogs]
      .reverse()
      .map((l) => `<div class="log-entry ${l.level}">[${Store.formatDT(l.time)}] ${esc(l.msg)}</div>`)
      .join("");
  }

  function renderAll() {
    document.getElementById("select-branch").value = state.activeBranch;
    renderPDV();
    renderGourmet();
    renderStock();
    renderProduction();
    renderFiscal();
    renderGestor();
    renderBridge();
  }

  /* ==================== MODALS & ACTIONS ==================== */
  function openReceipt(sale, cashReceived) {
    document.getElementById("receipt-text").textContent = Mod.buildNFCeText(sale, cashReceived);
    document.getElementById("modal-receipt").classList.remove("hidden");
  }

  function openTableModal(tableId) {
    activeTableId = Number(tableId);
    const t = state.tables.find((x) => x.id === activeTableId);
    if (!t) return;
    document.getElementById("modal-table-title").textContent = `${t.name} — Comanda Eletrônica`;
    const sellable = state.products.filter((p) => p.type !== "insumo");
    document.getElementById("table-add-prod").innerHTML = sellable
      .map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (${Store.formatBRL(p.price)}) · ${esc(p.sector)}</option>`)
      .join("");
    renderTableModalBody();
    document.getElementById("modal-table").classList.remove("hidden");
  }

  function renderTableModalBody() {
    const t = state.tables.find((x) => x.id === activeTableId);
    if (!t) return;
    const list = document.getElementById("table-items-list");
    list.innerHTML = t.items.length
      ? t.items.map((i, idx) => `
          <div class="cart-line">
            <div>
              <strong>${i.qty}x ${esc(i.name)}</strong>
              <span class="tag tag-info" style="margin-left:6px;">${esc(i.sector || "Cozinha")}</span>
            </div>
            <div class="qty-grp">
              <span class="mono">${Store.formatBRL(i.unitPrice * i.qty)}</span>
              <button type="button" class="qty-btn" data-rem-table-item="${idx}">×</button>
            </div>
          </div>`).join("")
      : `<div class="empty-box">Mesa livre. Adicione itens acima para abrir comanda.</div>`;

    const sub = t.items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
    const fee = document.getElementById("table-service-fee").checked ? sub * 0.1 : 0;
    const tot = sub + fee;
    const split = Math.max(1, parseInt(document.getElementById("table-split").value, 10) || 1);
    document.getElementById("table-split-label").textContent = split > 1 ? `Total (${split}x de ${Store.formatBRL(tot / split)})` : "Total da Mesa";
    document.getElementById("table-total-val").textContent = Store.formatBRL(tot);
    document.getElementById("btn-close-table-bill").disabled = t.items.length === 0;
  }

  function syncQueue() {
    if (!state.bridgeQueue.length) {
      toast("Fila Bridge já está zerada.");
      return;
    }
    const n = state.bridgeQueue.length;
    state.isOffline = false;
    state.sales.forEach((s) => { s.synced = true; });
    state.bridgeQueue = [];
    state.lastSync = Store.nowISO();
    logBridge("ok", `Replicação concluída: ${n} evento(s) sincronizado(s) com a Matriz.`);
    Store.saveState(state);
    renderAll();
    toast(`${n} evento(s) sincronizado(s) com a Matriz.`, "ok");
  }

  function toggleConnection() {
    state.isOffline = !state.isOffline;
    logBridge(state.isOffline ? "warn" : "ok", state.isOffline ? "Link interrompido: sistema operando em contingência offline (Bridge)." : "Link com a Matriz restabelecido.");
    Store.saveState(state);
    renderAll();
    toast(state.isOffline ? "Modo Offline ativo (Bridge)." : "Conexão online restabelecida.", state.isOffline ? "warn" : "ok");
  }

  /* ==================== EVENTS ==================== */
  function bindEvents() {
    document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
    document.getElementById("select-branch").addEventListener("change", (e) => {
      state.activeBranch = e.target.value;
      cart = [];
      Store.saveState(state);
      renderAll();
      toast(`Unidade ativa alterada para ${e.target.options[e.target.selectedIndex].text}.`);
    });

    // PDV
    document.getElementById("pdv-search").addEventListener("input", renderPDV);
    document.getElementById("pdv-cat-filter").addEventListener("change", renderPDV);
    document.getElementById("pdv-discount").addEventListener("input", renderPDV);
    document.getElementById("pdv-cash-in").addEventListener("input", renderPDV);

    document.getElementById("pdv-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-add]");
      if (!btn) return;
      const p = state.products.find((x) => x.id === btn.dataset.add);
      const avail = p ? p.stock[state.activeBranch] || 0 : 0;
      if (!p || avail <= 0) return;
      const ex = cart.find((i) => i.productId === p.id);
      if (ex) {
        if (ex.qty >= avail) { toast(`Limite de estoque (${avail} un.) atingido.`, "warn"); return; }
        ex.qty++;
      } else {
        cart.push({ productId: p.id, name: p.name, qty: 1, unitPrice: p.price, unitCost: p.cost });
      }
      renderPDV();
    });

    document.getElementById("pdv-cart-list").addEventListener("click", (e) => {
      const inc = e.target.closest("[data-inc]");
      const dec = e.target.closest("[data-dec]");
      if (inc) {
        const it = cart.find((i) => i.productId === inc.dataset.inc);
        const p = state.products.find((x) => x.id === inc.dataset.inc);
        if (it && p && it.qty < (p.stock[state.activeBranch] || 0)) it.qty++;
        renderPDV();
      }
      if (dec) {
        const idx = cart.findIndex((i) => i.productId === dec.dataset.dec);
        if (idx >= 0) {
          cart[idx].qty--;
          if (cart[idx].qty <= 0) cart.splice(idx, 1);
          renderPDV();
        }
      }
    });

    document.getElementById("btn-clear-cart").addEventListener("click", () => { cart = []; renderPDV(); });
    document.getElementById("pdv-payments").addEventListener("click", (e) => {
      const b = e.target.closest("[data-pay]");
      if (!b) return;
      paymentMethod = b.dataset.pay;
      document.querySelectorAll(".pay-opt").forEach((x) => x.classList.toggle("active", x === b));
      document.getElementById("pdv-cash-area").classList.toggle("hidden", paymentMethod !== "Dinheiro");
    });

    document.getElementById("btn-finish-sale").addEventListener("click", () => {
      if (!cart.length) return;
      registerSale({
        origin: "PDV Balcão",
        items: cart,
        discountPct: document.getElementById("pdv-discount").value,
        payMethod: paymentMethod,
        cashReceived: document.getElementById("pdv-cash-in").value
      });
      cart = [];
      document.getElementById("pdv-discount").value = 0;
      document.getElementById("pdv-cash-in").value = "";
      renderPDV();
    });

    // Gourmet
    document.getElementById("tables-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-open-table]");
      if (btn) openTableModal(btn.dataset.openTable);
    });

    document.getElementById("btn-table-add-item").addEventListener("click", () => {
      const t = state.tables.find((x) => x.id === activeTableId);
      const pid = document.getElementById("table-add-prod").value;
      const p = state.products.find((x) => x.id === pid);
      if (!t || !p) return;
      const ex = t.items.find((i) => i.productId === p.id);
      if (ex) ex.qty++;
      else t.items.push({ productId: p.id, name: p.name, qty: 1, unitPrice: p.price, unitCost: p.cost, sector: p.sector });
      Store.saveState(state);
      renderTableModalBody();
      renderGourmet();
      toast(`Item enviado para impressora: ${p.sector}.`, "ok");
    });

    document.getElementById("table-items-list").addEventListener("click", (e) => {
      const rem = e.target.closest("[data-rem-table-item]");
      if (!rem) return;
      const t = state.tables.find((x) => x.id === activeTableId);
      if (!t) return;
      t.items.splice(Number(rem.dataset.remTableItem), 1);
      Store.saveState(state);
      renderTableModalBody();
      renderGourmet();
    });

    document.getElementById("table-service-fee").addEventListener("change", renderTableModalBody);
    document.getElementById("table-split").addEventListener("input", renderTableModalBody);

    document.getElementById("btn-close-table-bill").addEventListener("click", () => {
      const t = state.tables.find((x) => x.id === activeTableId);
      if (!t || !t.items.length) return;
      const itemsToBill = t.items.map((i) => ({ ...i }));
      if (document.getElementById("table-service-fee").checked) {
        const fee = itemsToBill.reduce((s, i) => s + i.unitPrice * i.qty, 0) * 0.1;
        itemsToBill.push({ productId: "srv", name: "Taxa de Serviço (10%)", qty: 1, unitPrice: fee, unitCost: 0 });
      }
      t.items = [];
      document.getElementById("modal-table").classList.add("hidden");
      registerSale({ origin: `Gourmet ${t.name}`, items: itemsToBill, payMethod: "Crédito" });
    });

    document.getElementById("btn-sim-ifood").addEventListener("click", () => {
      const id = `IFD-${Math.floor(4900 + Math.random() * 900)}`;
      const order = {
        id,
        customer: "Marina Costa",
        address: "Vila Santa Cecília, VR",
        channel: "iFood",
        status: "Novo",
        total: 41.80,
        items: [
          { productId: "p4", name: "Hambúrguer Artesanal", qty: 1, unitPrice: 29.90, unitCost: 11.40 },
          { productId: "p5", name: "Suco Natural Laranja 500ml", qty: 1, unitPrice: 11.90, unitCost: 3.60 }
        ],
        createdAt: Store.nowISO()
      };
      state.deliveries.unshift(order);
      Store.saveState(state);
      renderGourmet();
      toast(`Novo pedido ${id} recebido via integração iFood!`, "ok");
    });

    document.getElementById("delivery-list").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-advance-del]");
      if (!btn) return;
      const d = state.deliveries.find((x) => x.id === btn.dataset.advanceDel);
      if (!d) return;
      const seq = ["Novo", "Em Preparo", "Saiu p/ Entrega", "Concluído"];
      const idx = seq.indexOf(d.status);
      if (idx >= 0 && idx < seq.length - 1) {
        d.status = seq[idx + 1];
        if (d.status === "Concluído") {
          registerSale({ origin: `iFood ${d.id}`, items: d.items, payMethod: "Pix" });
        } else {
          Store.saveState(state);
          renderGourmet();
          toast(`${d.id} atualizado para: ${d.status}.`);
        }
      }
    });

    // Estoque & Transferência
    document.getElementById("stock-search").addEventListener("input", renderStock);
    document.getElementById("btn-new-product").addEventListener("click", () => {
      document.getElementById("form-product").reset();
      document.getElementById("f-prod-id").value = "";
      document.getElementById("f-prod-sku").value = `7890${11 + state.products.length}`;
      document.getElementById("modal-product").classList.remove("hidden");
    });

    document.getElementById("stock-tbody").addEventListener("click", (e) => {
      const b = e.target.closest("[data-edit-prod]");
      if (!b) return;
      const p = state.products.find((x) => x.id === b.dataset.editProd);
      if (!p) return;
      document.getElementById("f-prod-id").value = p.id;
      document.getElementById("f-prod-sku").value = p.sku;
      document.getElementById("f-prod-cat").value = p.category;
      document.getElementById("f-prod-name").value = p.name;
      document.getElementById("f-prod-cost").value = p.cost;
      document.getElementById("f-prod-price").value = p.price;
      document.getElementById("f-prod-min").value = p.minStock;
      document.getElementById("f-prod-s1").value = p.stock.matriz;
      document.getElementById("f-prod-s2").value = p.stock.filial2;
      document.getElementById("f-prod-ncm").value = p.ncm;
      document.getElementById("f-prod-cfop").value = p.cfop;
      document.getElementById("f-prod-csosn").value = p.csosn;
      document.getElementById("f-prod-icms").value = p.icms;
      document.getElementById("modal-product").classList.remove("hidden");
    });

    document.getElementById("form-product").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = document.getElementById("f-prod-id").value;
      const cat = document.getElementById("f-prod-cat").value;
      const payload = {
        id: id || "p-" + Date.now().toString(36),
        sku: document.getElementById("f-prod-sku").value.trim(),
        name: document.getElementById("f-prod-name").value.trim(),
        category: cat,
        type: cat === "Insumo" ? "insumo" : "revenda",
        cost: parseFloat(document.getElementById("f-prod-cost").value),
        price: parseFloat(document.getElementById("f-prod-price").value),
        minStock: parseInt(document.getElementById("f-prod-min").value, 10),
        stock: {
          matriz: parseInt(document.getElementById("f-prod-s1").value, 10),
          filial2: parseInt(document.getElementById("f-prod-s2").value, 10)
        },
        ncm: document.getElementById("f-prod-ncm").value.trim(),
        cfop: document.getElementById("f-prod-cfop").value.trim(),
        csosn: document.getElementById("f-prod-csosn").value.trim(),
        icms: parseFloat(document.getElementById("f-prod-icms").value) || 0,
        sector: "Balcão"
      };
      if (id) state.products = state.products.map((x) => (x.id === id ? payload : x));
      else state.products.push(payload);
      Store.saveState(state);
      document.getElementById("modal-product").classList.add("hidden");
      renderAll();
      toast("Produto salvo no catálogo.", "ok");
    });

    document.getElementById("btn-open-transfer").addEventListener("click", () => {
      document.getElementById("tr-prod").innerHTML = state.products
        .map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (VR: ${p.stock.matriz} | BM: ${p.stock.filial2})</option>`)
        .join("");
      document.getElementById("modal-transfer").classList.remove("hidden");
    });

    document.getElementById("form-transfer").addEventListener("submit", (e) => {
      e.preventDefault();
      const pid = document.getElementById("tr-prod").value;
      const from = document.getElementById("tr-from").value;
      const to = document.getElementById("tr-to").value;
      const qty = parseInt(document.getElementById("tr-qty").value, 10);
      const p = state.products.find((x) => x.id === pid);
      if (!p || from === to || (p.stock[from] || 0) < qty) {
        toast("Verifique origem, destino e saldo disponível.", "warn");
        return;
      }
      p.stock[from] -= qty;
      p.stock[to] = (p.stock[to] || 0) + qty;
      if (state.isOffline) {
        state.bridgeQueue.push({ type: "TRANSFERENCIA", refId: p.sku, branch: from, createdAt: Store.nowISO() });
        logBridge("warn", `Transferência de ${qty}x ${p.name} (${from} -> ${to}) enfileirada no Bridge.`);
      } else {
        logBridge("ok", `Transferência de ${qty}x ${p.name} (${from} -> ${to}) sincronizada.`);
      }
      Store.saveState(state);
      document.getElementById("modal-transfer").classList.add("hidden");
      renderAll();
      toast(`Transferência de ${qty}x ${p.name} concluída.`, "ok");
    });

    // Produção (OP)
    document.getElementById("bom-list").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-run-op]");
      if (!btn) return;
      const r = state.recipes.find((x) => x.id === btn.dataset.runOp);
      const qty = parseInt(document.getElementById(`op-qty-${r.id}`).value, 10) || 1;
      const branch = state.activeBranch;
      // Verifica insumos
      for (const ing of r.ingredients) {
        const inp = state.products.find((x) => x.id === ing.productId);
        if (!inp || (inp.stock[branch] || 0) < ing.qty * qty) {
          toast(`Insumo insuficiente: ${inp ? inp.name : ing.productId}.`, "warn");
          return;
        }
      }
      let unitCost = 0;
      r.ingredients.forEach((ing) => {
        const inp = state.products.find((x) => x.id === ing.productId);
        inp.stock[branch] -= ing.qty * qty;
        unitCost += inp.cost * ing.qty;
      });
      const finished = state.products.find((x) => x.id === r.productId);
      if (finished) finished.stock[branch] = (finished.stock[branch] || 0) + qty;

      const opId = `OP-${101 + state.productionOrders.length}`;
      state.productionOrders.push({ id: opId, productName: r.name, qty, unitCost, branch, status: "Concluída", createdAt: Store.nowISO() });
      logBridge("ok", `${opId}: produzidas ${qty} un. de ${r.name} com baixa automática de insumos.`);
      Store.saveState(state);
      renderAll();
      toast(`${opId} concluída! +${qty} un. no estoque.`, "ok");
    });

    // Saneamento Fiscal
    document.getElementById("btn-run-sanitization").addEventListener("click", () => {
      const fixed = Mod.sanitizeCatalog(state.products);
      Store.saveState(state);
      renderAll();
      toast(fixed ? `Saneamento concluído: ${fixed} produto(s) regularizado(s)!` : "Catálogo já está 100% conforme.", "ok");
    });

    // Financeiro & Caixa
    document.getElementById("btn-cash-ops").addEventListener("click", () => document.getElementById("modal-cash").classList.remove("hidden"));
    document.getElementById("form-cash").addEventListener("submit", (e) => {
      e.preventDefault();
      state.cashMovements.push({
        id: "m-" + Date.now().toString(36),
        type: document.getElementById("cash-op-type").value,
        amount: parseFloat(document.getElementById("cash-op-val").value),
        note: document.getElementById("cash-op-note").value.trim(),
        createdAt: Store.nowISO()
      });
      Store.saveState(state);
      document.getElementById("modal-cash").classList.add("hidden");
      e.target.reset();
      renderGestor();
      toast("Movimentação de caixa registrada.", "ok");
    });

    document.getElementById("btn-new-bill").addEventListener("click", () => document.getElementById("modal-bill").classList.remove("hidden"));
    document.getElementById("form-bill").addEventListener("submit", (e) => {
      e.preventDefault();
      state.bills.unshift({
        id: "b-" + Date.now().toString(36),
        desc: document.getElementById("bill-desc").value.trim(),
        type: document.getElementById("bill-type").value,
        amount: parseFloat(document.getElementById("bill-val").value),
        due: document.getElementById("bill-due").value,
        status: "aberto"
      });
      Store.saveState(state);
      document.getElementById("modal-bill").classList.add("hidden");
      e.target.reset();
      renderGestor();
      toast("Título financeiro lançado.", "ok");
    });

    document.getElementById("bills-tbody").addEventListener("click", (e) => {
      const b = e.target.closest("[data-pay-bill]");
      if (!b) return;
      const bill = state.bills.find((x) => x.id === b.dataset.payBill);
      if (bill) {
        bill.status = "pago";
        Store.saveState(state);
        renderGestor();
        toast(`Título "${bill.desc}" baixado.`, "ok");
      }
    });

    document.getElementById("sales-tbody").addEventListener("click", (e) => {
      const b = e.target.closest("[data-nfce]");
      if (!b) return;
      const s = state.sales.find((x) => x.id === b.dataset.nfce);
      if (s) openReceipt(s);
    });

    // Bridge & Topbar
    document.getElementById("btn-toggle-conn").addEventListener("click", toggleConnection);
    document.getElementById("btn-bridge-toggle").addEventListener("click", toggleConnection);
    document.getElementById("btn-top-sync").addEventListener("click", syncQueue);
    document.getElementById("btn-bridge-sync").addEventListener("click", syncQueue);

    document.getElementById("btn-export-csv").addEventListener("click", () => {
      const blob = new Blob([Store.exportCSV(state.sales)], { type: "text/csv;charset=utf-8;" });
      const u = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = u;
      a.download = "varejoflow-erp-vendas.csv";
      a.click();
      URL.revokeObjectURL(u);
      toast("Relatório CSV exportado.", "ok");
    });

    document.getElementById("btn-reset-erp").addEventListener("click", () => {
      state = Store.createInitialState();
      cart = [];
      Store.saveState(state);
      renderAll();
      toast("Ambiente de demonstração restaurado.");
    });

    document.getElementById("btn-print-nfce").addEventListener("click", () => window.print());
    document.querySelectorAll("[data-close]").forEach((x) => x.addEventListener("click", () => document.getElementById(x.dataset.close).classList.add("hidden")));

    document.addEventListener("keydown", (e) => {
      if (e.key === "F2") { e.preventDefault(); switchTab("pdv"); document.getElementById("pdv-search").focus(); }
      if (e.key === "F9") { e.preventDefault(); if (cart.length) document.getElementById("btn-finish-sale").click(); }
      if (e.key === "Escape") document.querySelectorAll(".modal-mask").forEach((m) => m.classList.add("hidden"));
    });
  }

  bindEvents();
  renderAll();
})();
