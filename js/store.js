/**
 * VarejoFlow ERP — Camada de Estado e Persistência (Multi-Filial, Gourmet, Produção, Fiscal, Financeiro e Bridge)
 */
(function (global) {
  const STORAGE_KEY = "varejoflow_erp_v2";

  function nowISO() {
    return new Date().toISOString();
  }

  function formatBRL(v) {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);
  }

  function formatDT(iso) {
    if (!iso) return "—";
    return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  }

  function createInitialState() {
    const t1 = new Date(Date.now() - 1000 * 60 * 110).toISOString();
    const t2 = new Date(Date.now() - 1000 * 60 * 40).toISOString();

    return {
      activeBranch: "matriz",
      isOffline: false,
      lastSync: t2,
      drawerOpening: 200.0,
      cashMovements: [
        { id: "m1", type: "suprimento", amount: 50.0, note: "Reforço de troco moedas", createdAt: t1 }
      ],
      products: [
        // Produtos de Varejo e Gourmet (alguns com pendências fiscais propositais para o Saneamento Fiscal!)
        { id: "p1", sku: "789001", name: "Café Torrado 500g", category: "Mercearia", type: "revenda", cost: 13.50, price: 22.90, minStock: 8, stock: { matriz: 24, filial2: 12 }, ncm: "09012100", cfop: "5102", csosn: "102", icms: 18, sector: "Balcão" },
        { id: "p2", sku: "789002", name: "Refrigerante Cola 350ml", category: "Bebidas", type: "revenda", cost: 2.80, price: 6.50, minStock: 15, stock: { matriz: 42, filial2: 18 }, ncm: "22021000", cfop: "5405", csosn: "500", icms: 0, sector: "Bar" },
        { id: "p3", sku: "789003", name: "Arroz Tipo 1 5kg", category: "Mercearia", type: "revenda", cost: 21.00, price: 32.90, minStock: 10, stock: { matriz: 6, filial2: 14 }, ncm: "10063", cfop: "5102", csosn: "102", icms: 18, sector: "Balcão" }, // NCM inválido (5 dígitos)
        { id: "p4", sku: "789004", name: "Hambúrguer Artesanal", category: "Gourmet", type: "fabricado", cost: 11.40, price: 29.90, minStock: 5, stock: { matriz: 10, filial2: 6 }, ncm: "21069090", cfop: "5101", csosn: "102", icms: 18, sector: "Cozinha" },
        { id: "p5", sku: "789005", name: "Suco Natural Laranja 500ml", category: "Bebidas", type: "fabricado", cost: 3.60, price: 11.90, minStock: 8, stock: { matriz: 14, filial2: 5 }, ncm: "20091900", cfop: "", csosn: "102", icms: 18, sector: "Bar" }, // CFOP ausente
        { id: "p6", sku: "789006", name: "Cabo USB-C Reforçado", category: "Informática", type: "revenda", cost: 11.00, price: 29.90, minStock: 6, stock: { matriz: 15, filial2: 4 }, ncm: "85444200", cfop: "5102", csosn: "", icms: 0, sector: "Balcão" }, // CSOSN ausente
        { id: "p7", sku: "789007", name: "Pão Brioche (Insumo)", category: "Insumo", type: "insumo", cost: 2.20, price: 0, minStock: 10, stock: { matriz: 30, filial2: 15 }, ncm: "19059090", cfop: "5102", csosn: "102", icms: 12, sector: "Cozinha" },
        { id: "p8", sku: "789008", name: "Blend Carne 160g (Insumo)", category: "Insumo", type: "insumo", cost: 6.80, price: 0, minStock: 10, stock: { matriz: 28, filial2: 12 }, ncm: "02023000", cfop: "5102", csosn: "102", icms: 12, sector: "Cozinha" },
        { id: "p9", sku: "789009", name: "Queijo Cheddar Fatia (Insumo)", category: "Insumo", type: "insumo", cost: 2.40, price: 0, minStock: 12, stock: { matriz: 35, filial2: 16 }, ncm: "04069090", cfop: "5102", csosn: "102", icms: 12, sector: "Cozinha" },
        { id: "p10", sku: "789010", name: "Laranja Pera kg (Insumo)", category: "Insumo", type: "insumo", cost: 3.60, price: 0, minStock: 8, stock: { matriz: 20, filial2: 10 }, ncm: "08051000", cfop: "5102", csosn: "400", icms: 0, sector: "Bar" }
      ],
      recipes: [
        {
          id: "bom-1",
          productId: "p4",
          name: "Hambúrguer Artesanal",
          ingredients: [
            { productId: "p7", qty: 1 },
            { productId: "p8", qty: 1 },
            { productId: "p9", qty: 1 }
          ]
        },
        {
          id: "bom-2",
          productId: "p5",
          name: "Suco Natural Laranja 500ml",
          ingredients: [
            { productId: "p10", qty: 1 }
          ]
        }
      ],
      productionOrders: [
        { id: "OP-101", productName: "Hambúrguer Artesanal", qty: 10, unitCost: 11.40, branch: "matriz", status: "Concluída", createdAt: t1 }
      ],
      tables: [
        { id: 1, name: "Mesa 01", items: [{ productId: "p4", name: "Hambúrguer Artesanal", qty: 2, unitPrice: 29.90, unitCost: 11.40, sector: "Cozinha" }, { productId: "p2", name: "Refrigerante Cola 350ml", qty: 2, unitPrice: 6.50, unitCost: 2.80, sector: "Bar" }] },
        { id: 2, name: "Mesa 02", items: [] },
        { id: 3, name: "Mesa 03", items: [{ productId: "p5", name: "Suco Natural Laranja 500ml", qty: 1, unitPrice: 11.90, unitCost: 3.60, sector: "Bar" }] },
        { id: 4, name: "Mesa 04", items: [] },
        { id: 5, name: "Mesa 05", items: [] },
        { id: 6, name: "Mesa 06", items: [] }
      ],
      deliveries: [
        { id: "IFD-4821", customer: "Lucas Mendes", address: "Bairro Aterrado, VR", channel: "iFood", status: "Em Preparo", total: 42.90, items: [{ productId: "p4", name: "Hambúrguer Artesanal", qty: 1, unitPrice: 29.90, unitCost: 11.40 }, { productId: "p2", name: "Refrigerante Cola 350ml", qty: 2, unitPrice: 6.50, unitCost: 2.80 }], createdAt: t2 }
      ],
      bills: [
        { id: "b1", desc: "Fornecedor Distribuidora Sul Fluminense", type: "pagar", amount: 320.00, due: "2026-12-15", status: "aberto" },
        { id: "b2", desc: "Energia Elétrica — Loja Matriz", type: "pagar", amount: 185.00, due: "2026-12-10", status: "pago" },
        { id: "b3", desc: "Repasse Cartão Crédito (Adquirente)", type: "receber", amount: 245.50, due: "2026-12-18", status: "aberto" }
      ],
      sales: [
        {
          id: "NFCE-1001",
          origin: "PDV Balcão",
          branch: "matriz",
          createdAt: t1,
          paymentMethod: "Pix",
          discountPct: 0,
          subtotal: 55.80,
          total: 55.80,
          costTotal: 34.50,
          synced: true,
          accessKey: "33261209876543000199650010000010011928374651",
          items: [
            { productId: "p1", name: "Café Torrado 500g", qty: 1, unitPrice: 22.90, unitCost: 13.50 },
            { productId: "p3", name: "Arroz Tipo 1 5kg", qty: 1, unitPrice: 32.90, unitCost: 21.00 }
          ]
        },
        {
          id: "NFCE-1002",
          origin: "PDV Balcão",
          branch: "matriz",
          createdAt: t2,
          paymentMethod: "Dinheiro",
          discountPct: 0,
          subtotal: 36.40,
          total: 36.40,
          costTotal: 13.80,
          synced: true,
          accessKey: "33261209876543000199650010000010021928374652",
          items: [
            { productId: "p6", name: "Cabo USB-C Reforçado", qty: 1, unitPrice: 29.90, unitCost: 11.00 },
            { productId: "p2", name: "Refrigerante Cola 350ml", qty: 1, unitPrice: 6.50, unitCost: 2.80 }
          ]
        }
      ],
      bridgeQueue: [],
      bridgeLogs: [
        { time: t1, level: "ok", msg: "NFCE-1001 replicado para Matriz (VR) em 120ms." },
        { time: t2, level: "ok", msg: "NFCE-1002 replicado para Matriz (VR) em 98ms." }
      ]
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const init = createInitialState();
        saveState(init);
        return init;
      }
      const parsed = JSON.parse(raw);
      return parsed && Array.isArray(parsed.products) ? parsed : createInitialState();
    } catch (_e) {
      return createInitialState();
    }
  }

  function saveState(s) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch (_e) {}
  }

  function generateAccessKey(seq) {
    const pad = String(seq).padStart(9, "0");
    return `3326120987654300019965001${pad}1928374650`.slice(0, 44);
  }

  function exportCSV(sales) {
    const head = ["Cupom", "Origem", "Filial", "Data", "Pagamento", "Total (R$)", "Status Bridge"];
    const rows = sales.map((s) => [
      s.id, s.origin, s.branch, formatDT(s.createdAt), s.paymentMethod,
      s.total.toFixed(2).replace(".", ","), s.synced ? "Sincronizado" : "Pendente Offline"
    ]);
    return "\uFEFF" + [head, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(";")).join("\n");
  }

  global.ERPStore = {
    nowISO, formatBRL, formatDT, createInitialState, loadState, saveState, generateAccessKey, exportCSV
  };
})(window);
