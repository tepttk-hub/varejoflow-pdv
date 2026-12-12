/**
 * VarejoFlow PDV — Camada de Estado, LocalStorage e Fila Bridge Offline/Online
 */
(function (global) {
  const STORAGE_KEY = "varejoflow_pdv_v1";

  function nowISO() {
    return new Date().toISOString();
  }

  function formatBRL(value) {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL"
    }).format(Number(value) || 0);
  }

  function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return d.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function createDemoState() {
    const t1 = new Date(Date.now() - 1000 * 60 * 95).toISOString();
    const t2 = new Date(Date.now() - 1000 * 60 * 35).toISOString();

    return {
      isOffline: false,
      lastSync: t2,
      products: [
        { id: "p1", sku: "789001", name: "Café Torrado 500g", category: "Mercearia", cost: 13.50, price: 21.90, stock: 24, minStock: 8 },
        { id: "p2", sku: "789002", name: "Leite Integral 1L", category: "Bebidas", cost: 4.10, price: 6.49, stock: 38, minStock: 12 },
        { id: "p3", sku: "789003", name: "Refrigerante Cola 2L", category: "Bebidas", cost: 6.20, price: 10.50, stock: 16, minStock: 10 },
        { id: "p4", sku: "789004", name: "Arroz Tipo 1 5kg", category: "Mercearia", cost: 21.00, price: 31.90, stock: 6, minStock: 8 },
        { id: "p5", sku: "789005", name: "Pão Francês (kg)", category: "Padaria", cost: 8.40, price: 16.90, stock: 14, minStock: 5 },
        { id: "p6", sku: "789006", name: "Água Mineral 500ml", category: "Bebidas", cost: 1.15, price: 3.00, stock: 45, minStock: 15 },
        { id: "p7", sku: "789007", name: "Sabonete Neutro 90g", category: "Higiene", cost: 2.10, price: 4.20, stock: 4, minStock: 10 },
        { id: "p8", sku: "789008", name: "Cabo USB-C Reforçado", category: "Informática", cost: 12.00, price: 29.90, stock: 11, minStock: 4 },
        { id: "p9", sku: "789009", name: "Bolo de Cenoura Fatia", category: "Padaria", cost: 4.50, price: 9.90, stock: 9, minStock: 4 },
        { id: "p10", sku: "789010", name: "Suco Natural Laranja 1L", category: "Hortifruti", cost: 7.80, price: 13.90, stock: 3, minStock: 6 }
      ],
      sales: [
        {
          id: "CUP-1001",
          createdAt: t1,
          paymentMethod: "Pix",
          discountPct: 0,
          subtotal: 53.80,
          total: 53.80,
          costTotal: 34.50,
          synced: true,
          items: [
            { productId: "p1", sku: "789001", name: "Café Torrado 500g", qty: 1, unitPrice: 21.90, unitCost: 13.50 },
            { productId: "p4", sku: "789004", name: "Arroz Tipo 1 5kg", qty: 1, unitPrice: 31.90, unitCost: 21.00 }
          ]
        },
        {
          id: "CUP-1002",
          createdAt: t2,
          paymentMethod: "Crédito",
          discountPct: 5,
          subtotal: 50.30,
          total: 47.79,
          costTotal: 22.70,
          synced: true,
          items: [
            { productId: "p8", sku: "789008", name: "Cabo USB-C Reforçado", qty: 1, unitPrice: 29.90, unitCost: 12.00 },
            { productId: "p3", sku: "789003", name: "Refrigerante Cola 2L", qty: 1, unitPrice: 10.50, unitCost: 6.20 },
            { productId: "p9", sku: "789009", name: "Bolo de Cenoura Fatia", qty: 1, unitPrice: 9.90, unitCost: 4.50 }
          ]
        }
      ],
      bridgeLogs: [
        { time: t1, level: "ok", message: "CUP-1001 sincronizado em tempo real com a retaguarda ERP." },
        { time: t2, level: "ok", message: "CUP-1002 sincronizado em tempo real com a retaguarda ERP." }
      ]
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const demo = createDemoState();
        saveState(demo);
        return demo;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.products)) return createDemoState();
      return parsed;
    } catch (_e) {
      return createDemoState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_e) {
      // ignora erro de quota
    }
  }

  function nextCouponId(sales) {
    return "CUP-" + (1001 + sales.length);
  }

  function exportSalesCSV(sales) {
    const header = ["Cupom", "Data/Hora", "Pagamento", "Itens", "Subtotal (R$)", "Desconto (%)", "Total (R$)", "Status Bridge"];
    const rows = sales.map((s) => [
      s.id,
      formatDateTime(s.createdAt),
      s.paymentMethod,
      s.items.reduce((acc, i) => acc + i.qty, 0),
      s.subtotal.toFixed(2).replace(".", ","),
      s.discountPct,
      s.total.toFixed(2).replace(".", ","),
      s.synced ? "Sincronizada" : "Pendente Offline"
    ]);
    return "\uFEFF" + [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n");
  }

  global.VFStore = {
    nowISO,
    formatBRL,
    formatDateTime,
    createDemoState,
    loadState,
    saveState,
    nextCouponId,
    exportSalesCSV
  };
})(window);
