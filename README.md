# 🛒 VarejoFlow PDV — Mini-ERP, Frente de Caixa & Sync Offline

<p align="left">
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5" />
  <img src="https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white" alt="CSS3" />
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript" />
  <img src="https://img.shields.io/badge/SQL-4479A1?style=for-the-badge&logo=postgresql&logoColor=white" alt="SQL" />
</p>

**VarejoFlow PDV** é um protótipo funcional de **automação comercial para varejo** que integra quatro pilares reais de sistemas ERP/PDV:

1. **Frente de Caixa (PDV)** rápido com busca por SKU/nome, atalhos de teclado (`F2` e `F9`), descontos, formas de pagamento (Pix, Crédito, Débito e Dinheiro com cálculo de troco) e geração de **Cupom Não-Fiscal** imprimível.
2. **Retaguarda de Estoque & Produtos** com baixa automática a cada venda, cálculo de **margem de lucro (%)**, reposição rápida e alertas de **estoque crítico** para prevenção de ruptura.
3. **Painel Gestor** em tempo real com KPIs (faturamento, lucro bruto estimado, margem média, ticket médio), gráficos de vendas por pagamento, top produtos mais vendidos e exportação de relatório **CSV**.
4. **Módulo Bridge (Contingência Offline/Online):** permite simular queda de internet na loja enquanto o PDV **continua vendendo normalmente**, salvando os cupons em uma fila local e sincronizando tudo com a retaguarda assim que a conexão retorna.

🔗 **Demo ao vivo (GitHub Pages):** https://tepttk-hub.github.io/varejoflow-pdv/

---

## 🗂️ Arquitetura & Modelagem SQL

```text
varejoflow-pdv/
├── index.html             # Interface dos 4 módulos (PDV, Estoque, Gestor, Bridge)
├── css/
│   └── styles.css         # Design system responsivo voltado para operação de caixa
├── js/
│   ├── store.js           # Persistência em LocalStorage, catálogo e exportação CSV
│   ├── pdv.js             # Regras de cálculo de carrinho, troco e geração de cupom
│   ├── gestor.js          # KPIs gerenciais e gráficos de desempenho
│   └── app.js             # Controlador de módulos, atalhos F2/F9 e fila Bridge
├── database/
│   └── schema.sql         # Modelagem relacional SQL (produtos, vendas, itens_venda, fila_bridge) + queries gerenciais
├── LICENSE
└── README.md
```

O arquivo [`database/schema.sql`](database/schema.sql) documenta a modelagem relacional das tabelas (`produtos`, `vendas`, `itens_venda` e `fila_sincronizacao_bridge`) com chaves primárias, estrangeiras, constraints de integridade e consultas gerenciais (`JOIN`, `GROUP BY`, margem e estoque crítico).

---

## 🚀 Como testar

- Acesse a demo online: https://tepttk-hub.github.io/varejoflow-pdv/
- Ou baixe o repositório e abra `index.html` diretamente no navegador (zero dependências).

**Dica de teste:** clique em **"Simular Queda de Internet"** no menu lateral, faça uma venda no PDV e veja o cupom entrar na fila local do **Bridge** — depois clique em **"Sincronizar Fila"**!

---

## 👨‍💻 Autor

Desenvolvido por **Peterson Lucas** — [GitHub](https://github.com/tepttk-hub) · [LinkedIn](https://www.linkedin.com/in/peterson-lucas-ba255543a/)
