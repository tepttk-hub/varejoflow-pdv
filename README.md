# VarejoFlow ERP — Gestão Comercial, PDV, Gourmet, Produção e Fiscal

Aplicação web de **automação comercial para varejo brasileiro** estruturada em 7 módulos integrados, inspirada na arquitetura real de sistemas ERP/PDV de mercado (como **E-Trade**, **Bling**, **Omie**, **Linx** e **TOTVS**).

**Demo ao vivo (GitHub Pages):** https://tepttk-hub.github.io/varejoflow-pdv/

---

## Módulos Implementados

1. **Frente de Caixa (PDV):** busca rápida por SKU/nome (`F2`), atalho de finalização (`F9`), desconto percentual, Pix/Crédito/Débito/Dinheiro com troco automático, movimentações de gaveta (**Sangria / Suprimento**) e emissão de **DANFE NFC-e** simulado (chave de acesso de 44 dígitos + tributos aproximados).
2. **Gourmet & Delivery:** mapa interativo de mesas e comandas por setor de impressão (`Cozinha` / `Bar`), taxa de serviço (10%), divisão de conta por número de pessoas e simulador de recebimento de pedidos **iFood** com avanço de status e faturamento automático.
3. **Estoque Multi-Filial & Curva ABC:** consulta cruzada entre **Matriz (Volta Redonda/RJ)** e **Filial 02 (Barra Mansa/RJ)**, transferência de mercadorias entre filiais, classificação automática de **Curva ABC** (A/B/C por faturamento) e alertas de estoque mínimo.
4. **Produção & Ficha Técnica (OP):** composição de fichas técnicas (insumos -> produto acabado) e emissão de **Ordens de Produção** com validação de saldo, baixa automática de matérias-primas e cálculo do custo unitário real.
5. **Saneamento Fiscal:** auditoria automática de **NCM** (8 dígitos), **CFOP** (`5101`/`5102`/`5405`), **CSOSN** e **ICMS**, com regularização em lote para evitar rejeição na SEFAZ.
6. **Financeiro & DRE:** Demonstrativo de Resultado do Exercício (**DRE**) em tempo real (Receita Bruta, Descontos, Receita Líquida, CMV, Lucro Bruto, Despesas e Resultado Líquido), controle de saldo de gaveta, contas a pagar/receber e exportação **CSV**.
7. **Bridge (Contingência Offline/Online):** simulação de queda de link de internet mantendo PDV, Gourmet e transferências operando normalmente em fila local, com replicação ordenada para a Matriz ao restabelecer a conexão.

---

## Estrutura de Arquivos

```text
varejoflow-pdv/
├── index.html             # Interface dos 7 módulos e modais operacionais
├── css/
│   └── styles.css         # Layout corporativo claro de alta densidade
├── js/
│   ├── store.js           # Persistência LocalStorage, filiais, catálogo e CSV
│   ├── modules.js         # Motor fiscal, Curva ABC, DRE e geração de NFC-e
│   └── app.js             # Controlador de módulos, atalhos F2/F9 e fila Bridge
├── database/
│   └── schema.sql         # Modelagem SQL completa (9 tabelas + consultas DRE/Fiscal/Filiais)
├── GUIA_ENTREVISTA.md     # Guia técnico detalhado de todos os módulos e regras de negócio
└── LICENSE
```

## Execução Local

Basta abrir `index.html` diretamente no navegador ou acessar https://tepttk-hub.github.io/varejoflow-pdv/.
