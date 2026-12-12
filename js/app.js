/**
 * VarejoFlow PDV — Controlador Principal de Interface
 */
(function () {
  const Store = window.VFStore;
  const PDV = window.VFPDV;
  const Gestor = window.VFGestor;

  let state = Store.loadState();
  let cart = [];
  let paymentMethod = "Pix";

  const TAB_META = {
    pdv: ["Frente de Caixa (PDV)", "Operação rápida touch & teclado com baixa automática de estoque"],
    estoque: ["Estoque & Produtos", "Cadastro de itens, margem de lucro e alertas de estoque mínimo"],
    gestor: ["Painel Gestor", "Indicadores de faturamento, lucro estimado, ticket médio e vendas"],
    bridge: ["Bridge (Sync Offline/Online)", "Continuidade de vendas sem internet com fila local de sincronização"]
  };

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toast(msg, type = "info") {
    const c = document.getElementById("toast-container");
    const div = document.createElement("div");
    div.className = `toast ${type}`;
    div.textContent = msg;
    c.appendChild(div);
    setTimeout(() => div.remove(), 3000);
  }

  function getPendingSales() {
    return state.sales.filter((s) => !s.synced);
  }

  function switchTab(tab) {
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${tab}`));
    const [title, sub] = TAB_META[tab] || TAB_META.pdv;
    document.getElementById("page-title").textContent = title;
    document.getElementById("page-subtitle").textContent = sub;
  }

  function renderConnectionState() {
    const pending = getPendingSales().length;
    const card = document.getElementById("connection-card");
    const dot = document.getElementById("conn-dot");
    const label = document.getElementById("conn-label");
    const desc = document.getElementById("conn-desc");
    const btnToggle = document.getElementById("btn-toggle-offline");
    const btnSyncNow = document.getElementById("btn-sync-now");
    const navPending = document.getElementById("nav-pending-sync");

    card.classList.toggle("offline", state.isOffline);
    dot.className = `status-dot ${state.isOffline ? "offline" : "online"}`;
    label.textContent = state.isOffline ? "Modo Offline (Bridge)" : "Servidor Online";
    desc.textContent = state.isOffline
      ? "Sem internet: vendas salvas na fila local para envio posterior."
      : "Vendas sincronizam imediatamente com a retaguarda.";
    btnToggle.textContent = state.isOffline ? "Restaurar Conexão Online" : "Simular Queda de Internet";

    document.getElementById("sync-btn-count").textContent = pending;
    btnSyncNow.classList.toggle("hidden", pending === 0);

    navPending.textContent = pending;
    navPending.classList.toggle("hidden", pending === 0);

    // Bridge tab stats
    document.getElementById("bridge-status-text").textContent = state.isOffline ? "OFFLINE (FILA LOCAL)" : "ONLINE";
    document.getElementById("bridge-queue-count").textContent = pending;
    document.getElementById("bridge-last-sync").textContent = Store.formatDateTime(state.lastSync);

    const logsEl = document.getElementById("bridge-logs");
    logsEl.innerHTML = [...state.bridgeLogs]
      .reverse()
      .map(
        (l) => `<div class="log-line ${l.level}">[${Store.formatDateTime(l.time)}] ${esc(l.message)}</div>`
      )
      .join("");
  }

  function renderCategoryFilter() {
    const select = document.getElementById("pdv-category-filter");
    const current = select.value;
    const cats = [...new Set(state.products.map((p) => p.category))].sort();
    select.innerHTML =
      `<option value="all">Todas categorias</option>` +
      cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    if (cats.includes(current)) select.value = current;
  }

  function renderPDVCatalog() {
    const q = document.getElementById("pdv-search").value.trim().toLowerCase();
    const cat = document.getElementById("pdv-category-filter").value;
    const grid = document.getElementById("pdv-products-grid");

    const filtered = state.products.filter((p) => {
      if (cat !== "all" && p.category !== cat) return false;
      if (q && !`${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if (!filtered.length) {
      grid.innerHTML = `<p style="color:var(--muted); font-size:0.86rem;">Nenhum produto encontrado.</p>`;
      return;
    }

    grid.innerHTML = filtered
      .map((p) => {
        const stockClass = p.stock <= 0 ? "out" : p.stock <= p.minStock ? "low" : "";
        const stockLabel = p.stock <= 0 ? "Sem estoque" : `${p.stock} un.`;
        return `
          <button type="button" class="product-tile" data-add-prod="${esc(p.id)}" ${p.stock <= 0 ? "disabled" : ""}>
            <div class="tile-top">
              <span class="tile-sku">${esc(p.sku)}</span>
              <span>${esc(p.category)}</span>
            </div>
            <div class="tile-name">${esc(p.name)}</div>
            <div class="tile-bottom">
              <span class="tile-price">${Store.formatBRL(p.price)}</span>
              <span class="tile-stock ${stockClass}">${stockLabel}</span>
            </div>
          </button>
        `;
      })
      .join("");
  }

  function renderCart() {
    const listEl = document.getElementById("cart-list");
    const totalQty = cart.reduce((s, i) => s + i.qty, 0);
    document.getElementById("cart-items-count").textContent = `${totalQty} ${totalQty === 1 ? "item" : "itens"}`;

    if (!cart.length) {
      listEl.innerHTML = `<div class="cart-empty">Clique nos produtos ao lado para montar o cupom.</div>`;
    } else {
      listEl.innerHTML = cart
        .map(
          (item) => `
          <div class="cart-item">
            <div class="cart-item-info">
              <div class="cart-item-name">${esc(item.name)}</div>
              <div class="cart-item-sub">${Store.formatBRL(item.unitPrice)} × ${item.qty} = <strong>${Store.formatBRL(item.unitPrice * item.qty)}</strong></div>
            </div>
            <div class="qty-controls">
              <button type="button" class="qty-btn" data-qty-dec="${esc(item.productId)}">−</button>
              <span>${item.qty}</span>
              <button type="button" class="qty-btn" data-qty-inc="${esc(item.productId)}">+</button>
            </div>
          </div>
        `
        )
        .join("");
    }

    const discountPct = document.getElementById("cart-discount").value;
    const totals = PDV.calculateCartTotals(cart, discountPct);
    document.getElementById("cart-subtotal").textContent = Store.formatBRL(totals.subtotal);
    document.getElementById("cart-total").textContent = Store.formatBRL(totals.total);
    document.getElementById("btn-checkout").disabled = cart.length === 0;

    updateCashChange(totals.total);
  }

  function updateCashChange(total) {
    const received = parseFloat(document.getElementById("cash-received").value) || 0;
    const change = Math.max(0, received - total);
    document.getElementById("cash-change").textContent = Store.formatBRL(change);
  }

  function renderStockTable() {
    const q = document.getElementById("stock-search").value.trim().toLowerCase();
    const tbody = document.getElementById("stock-table-body");
    const lowCount = state.products.filter((p) => p.stock <= p.minStock).length;
    const navLow = document.getElementById("nav-low-stock");
    navLow.textContent = lowCount;
    navLow.classList.toggle("hidden", lowCount === 0);

    const rows = state.products.filter(
      (p) => !q || `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q)
    );

    tbody.innerHTML = rows
      .map((p) => {
        const margin = p.price > 0 ? ((p.price - p.cost) / p.price) * 100 : 0;
        const badgeClass = p.stock <= 0 ? "badge-danger" : p.stock <= p.minStock ? "badge-amber" : "badge-emerald";
        return `
          <tr>
            <td class="mono-id">${esc(p.sku)}</td>
            <td><strong>${esc(p.name)}</strong></td>
            <td>${esc(p.category)}</td>
            <td class="num">${Store.formatBRL(p.cost)}</td>
            <td class="num">${Store.formatBRL(p.price)}</td>
            <td class="num">${margin.toFixed(0)}%</td>
            <td class="num"><span class="pill ${badgeClass}">${p.stock} un.</span></td>
            <td class="num">
              <button class="table-action" data-restock="${esc(p.id)}">+10 un.</button>
              <button class="table-action" data-edit-prod="${esc(p.id)}">Editar</button>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderGestor() {
    const kpis = Gestor.computeKPIs(state.products, state.sales);
    document.getElementById("kpi-revenue").textContent = Store.formatBRL(kpis.revenue);
    document.getElementById("kpi-sales-count").textContent = `${kpis.salesCount} vendas registradas`;
    document.getElementById("kpi-profit").textContent = Store.formatBRL(kpis.profit);
    document.getElementById("kpi-margin").textContent = `Margem média: ${kpis.marginPct.toFixed(1)}%`;
    document.getElementById("kpi-ticket").textContent = Store.formatBRL(kpis.ticketAvg);
    document.getElementById("kpi-low-stock").textContent = kpis.lowStockCount;

    const payments = Gestor.computePaymentBreakdown(state.sales).map((p) => ({
      label: p.label,
      value: p.amount,
      pct: p.pct
    }));
    Gestor.renderHorizontalBars(
      document.getElementById("chart-payments"),
      payments,
      (r) => `${Store.formatBRL(r.value)} (${r.pct.toFixed(0)}%)`
    );

    const topProducts = Gestor.computeTopProducts(state.sales).map((t) => ({
      label: `${t.name} (${t.qty} un.)`,
      value: t.revenue
    }));
    Gestor.renderHorizontalBars(
      document.getElementById("chart-top-products"),
      topProducts,
      (r) => Store.formatBRL(r.value)
    );

    const tbody = document.getElementById("sales-history-body");
    tbody.innerHTML = [...state.sales]
      .reverse()
      .map((s) => {
        const qty = s.items.reduce((acc, i) => acc + i.qty, 0);
        const syncPill = s.synced
          ? `<span class="pill badge-emerald">Sincronizada</span>`
          : `<span class="pill badge-amber">Pendente Bridge</span>`;
        return `
          <tr>
            <td class="mono-id"><strong>${esc(s.id)}</strong></td>
            <td>${Store.formatDateTime(s.createdAt)}</td>
            <td>${qty} un.</td>
            <td>${esc(s.paymentMethod)}</td>
            <td>${syncPill}</td>
            <td class="num"><strong>${Store.formatBRL(s.total)}</strong></td>
            <td class="num"><button class="table-action" data-view-receipt="${esc(s.id)}">Cupom</button></td>
          </tr>
        `;
      })
      .join("");
  }

  function renderAll() {
    renderCategoryFilter();
    renderPDVCatalog();
    renderCart();
    renderStockTable();
    renderGestor();
    renderConnectionState();
  }

  function addToCart(productId) {
    const prod = state.products.find((p) => p.id === productId);
    if (!prod || prod.stock <= 0) return;

    const existing = cart.find((i) => i.productId === productId);
    if (existing) {
      if (existing.qty >= prod.stock) {
        toast(`Estoque máximo disponível (${prod.stock} un.) atingido.`, "warn");
        return;
      }
      existing.qty += 1;
    } else {
      cart.push({
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        qty: 1,
        unitPrice: prod.price,
        unitCost: prod.cost
      });
    }
    renderCart();
  }

  function finalizeSale() {
    if (!cart.length) return;
    const discountPct = document.getElementById("cart-discount").value;
    const totals = PDV.calculateCartTotals(cart, discountPct);
    const cashReceived = document.getElementById("cash-received").value;

    const sale = {
      id: Store.nextCouponId(state.sales),
      createdAt: Store.nowISO(),
      paymentMethod,
      discountPct: totals.discountPct,
      subtotal: totals.subtotal,
      total: totals.total,
      costTotal: totals.costTotal,
      synced: !state.isOffline,
      items: cart.map((c) => ({ ...c }))
    };

    // Baixa automática de estoque
    cart.forEach((item) => {
      const prod = state.products.find((p) => p.id === item.productId);
      if (prod) prod.stock = Math.max(0, prod.stock - item.qty);
    });

    state.sales.push(sale);
    if (state.isOffline) {
      state.bridgeLogs.push({
        time: sale.createdAt,
        level: "warn",
        message: `${sale.id} (${Store.formatBRL(sale.total)}) gravado na fila local OFFLINE.`
      });
      toast(`${sale.id} salvo na fila offline (Bridge)!`, "warn");
    } else {
      state.lastSync = sale.createdAt;
      state.bridgeLogs.push({
        time: sale.createdAt,
        level: "ok",
        message: `${sale.id} (${Store.formatBRL(sale.total)}) sincronizado com a retaguarda ERP.`
      });
      toast(`Venda ${sale.id} finalizada com sucesso!`, "success");
    }

    Store.saveState(state);
    cart = [];
    document.getElementById("cart-discount").value = 0;
    document.getElementById("cash-received").value = "";
    renderAll();

    openReceiptModal(sale, cashReceived);
  }

  function syncBridgeQueue() {
    const pending = getPendingSales();
    if (!pending.length) {
      toast("Nenhuma venda pendente na fila Bridge.", "info");
      return;
    }
    if (state.isOffline) {
      state.isOffline = false;
    }
    const ts = Store.nowISO();
    pending.forEach((s) => {
      s.synced = true;
    });
    state.lastSync = ts;
    state.bridgeLogs.push({
      time: ts,
      level: "ok",
      message: `Bridge sincronizou ${pending.length} venda(s) pendente(s) com o ERP.`
    });
    Store.saveState(state);
    renderAll();
    toast(`${pending.length} venda(s) sincronizada(s) com sucesso!`, "success");
  }

  function toggleOfflineMode() {
    state.isOffline = !state.isOffline;
    state.bridgeLogs.push({
      time: Store.nowISO(),
      level: state.isOffline ? "warn" : "ok",
      message: state.isOffline
        ? "Conexão interrompida: PDV entrou em contingência offline (Bridge)."
        : "Conexão restabelecida com o servidor ERP."
    });
    Store.saveState(state);
    renderAll();
    toast(state.isOffline ? "Modo Offline ativado — PDV continua operando!" : "Conexão online restabelecida!", state.isOffline ? "warn" : "success");
  }

  function openReceiptModal(sale, cashReceived) {
    document.getElementById("receipt-content").textContent = PDV.buildReceiptText(sale, cashReceived);
    document.getElementById("modal-receipt").classList.remove("hidden");
  }

  function openProductModal(prod = null) {
    document.getElementById("modal-product-title").textContent = prod ? "Editar Produto" : "Novo Produto";
    document.getElementById("prod-id").value = prod ? prod.id : "";
    document.getElementById("prod-sku").value = prod ? prod.sku : `7890${11 + state.products.length}`;
    document.getElementById("prod-name").value = prod ? prod.name : "";
    document.getElementById("prod-category").value = prod ? prod.category : "Mercearia";
    document.getElementById("prod-cost").value = prod ? prod.cost : "";
    document.getElementById("prod-price").value = prod ? prod.price : "";
    document.getElementById("prod-stock").value = prod ? prod.stock : 10;
    document.getElementById("prod-min").value = prod ? prod.minStock : 5;
    document.getElementById("modal-product").classList.remove("hidden");
  }

  function bindEvents() {
    // Tabs
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // PDV search & filter
    document.getElementById("pdv-search").addEventListener("input", renderPDVCatalog);
    document.getElementById("pdv-category-filter").addEventListener("change", renderPDVCatalog);
    document.getElementById("stock-search").addEventListener("input", renderStockTable);

    // Add to cart
    document.getElementById("pdv-products-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-add-prod]");
      if (btn) addToCart(btn.dataset.addProd);
    });

    // Cart qty & clear
    document.getElementById("cart-list").addEventListener("click", (e) => {
      const inc = e.target.closest("[data-qty-inc]");
      const dec = e.target.closest("[data-qty-dec]");
      if (inc) addToCart(inc.dataset.qtyInc);
      if (dec) {
        const idx = cart.findIndex((i) => i.productId === dec.dataset.qtyDec);
        if (idx >= 0) {
          cart[idx].qty -= 1;
          if (cart[idx].qty <= 0) cart.splice(idx, 1);
          renderCart();
        }
      }
    });

    document.getElementById("btn-clear-cart").addEventListener("click", () => {
      cart = [];
      renderCart();
    });

    document.getElementById("cart-discount").addEventListener("input", renderCart);
    document.getElementById("cash-received").addEventListener("input", () => {
      const totals = PDV.calculateCartTotals(cart, document.getElementById("cart-discount").value);
      updateCashChange(totals.total);
    });

    // Payment methods
    document.getElementById("payment-methods").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-method]");
      if (!btn) return;
      paymentMethod = btn.dataset.method;
      document.querySelectorAll(".pay-btn").forEach((b) => b.classList.toggle("active", b === btn));
      document.getElementById("cash-box").classList.toggle("hidden", paymentMethod !== "Dinheiro");
    });

    document.getElementById("btn-checkout").addEventListener("click", finalizeSale);

    // Bridge buttons
    document.getElementById("btn-toggle-offline").addEventListener("click", toggleOfflineMode);
    document.getElementById("btn-bridge-toggle").addEventListener("click", toggleOfflineMode);
    document.getElementById("btn-sync-now").addEventListener("click", syncBridgeQueue);
    document.getElementById("btn-bridge-sync").addEventListener("click", syncBridgeQueue);

    // Stock table actions
    document.getElementById("btn-new-product").addEventListener("click", () => openProductModal());
    document.getElementById("stock-table-body").addEventListener("click", (e) => {
      const restock = e.target.closest("[data-restock]");
      const edit = e.target.closest("[data-edit-prod]");
      if (restock) {
        const p = state.products.find((x) => x.id === restock.dataset.restock);
        if (p) {
          p.stock += 10;
          Store.saveState(state);
          renderAll();
          toast(`+10 unidades adicionadas em ${p.name}.`, "success");
        }
      }
      if (edit) {
        const p = state.products.find((x) => x.id === edit.dataset.editProd);
        if (p) openProductModal(p);
      }
    });

    // Save product
    document.getElementById("form-product").addEventListener("submit", (e) => {
      e.preventDefault();
      const id = document.getElementById("prod-id").value;
      const payload = {
        id: id || "p-" + Date.now().toString(36),
        sku: document.getElementById("prod-sku").value.trim(),
        name: document.getElementById("prod-name").value.trim(),
        category: document.getElementById("prod-category").value,
        cost: parseFloat(document.getElementById("prod-cost").value),
        price: parseFloat(document.getElementById("prod-price").value),
        stock: parseInt(document.getElementById("prod-stock").value, 10),
        minStock: parseInt(document.getElementById("prod-min").value, 10)
      };

      if (id) {
        state.products = state.products.map((p) => (p.id === id ? payload : p));
        toast("Produto atualizado!", "success");
      } else {
        state.products.push(payload);
        toast("Produto cadastrado!", "success");
      }
      Store.saveState(state);
      document.getElementById("modal-product").classList.add("hidden");
      renderAll();
    });

    // Sales history receipt button
    document.getElementById("sales-history-body").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-view-receipt]");
      if (!btn) return;
      const sale = state.sales.find((s) => s.id === btn.dataset.viewReceipt);
      if (sale) openReceiptModal(sale);
    });

    // Export CSV & Reset
    document.getElementById("btn-export-sales").addEventListener("click", () => {
      const csv = Store.exportSalesCSV(state.sales);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "varejoflow-vendas.csv";
      a.click();
      URL.revokeObjectURL(url);
      toast("Relatório CSV exportado!", "success");
    });

    document.getElementById("btn-reset-data").addEventListener("click", () => {
      state = Store.createDemoState();
      cart = [];
      Store.saveState(state);
      renderAll();
      toast("Dados de demonstração restaurados.", "info");
    });

    document.getElementById("btn-print-receipt").addEventListener("click", () => window.print());

    // Close modals
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => document.getElementById(btn.dataset.close).classList.add("hidden"));
    });

    // POS Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (e.key === "F2") {
        e.preventDefault();
        switchTab("pdv");
        document.getElementById("pdv-search").focus();
      } else if (e.key === "F9") {
        e.preventDefault();
        if (cart.length > 0) finalizeSale();
      } else if (e.key === "Escape") {
        document.getElementById("modal-product").classList.add("hidden");
        document.getElementById("modal-receipt").classList.add("hidden");
      }
    });
  }

  bindEvents();
  renderAll();
})();
