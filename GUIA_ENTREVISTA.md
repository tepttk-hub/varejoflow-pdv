# Guia Técnico de Estudo — VarejoFlow ERP (Preparação para Entrevista)

Este guia resume **o que cada módulo faz**, **qual problema real do varejo ele resolve** e **como explicar a arquitetura técnica** na entrevista.

---

## 1. Frente de Caixa (PDV) & NFC-e
- **Problema real:** O caixa de uma loja precisa ser rápido (teclado + toque), controlar o dinheiro físico da gaveta e emitir o comprovante fiscal (NFC-e).
- **Como funciona no código (`js/app.js` + `js/modules.js`):**
  - `F2` foca a busca por SKU/nome; `F9` finaliza o cupom.
  - Ao finalizar a venda, `registerSale()` calcula subtotal, desconto, total e **CMV (Custo da Mercadoria Vendida)**, dá baixa no estoque da **filial ativa** e gera uma chave simulada de 44 dígitos no DANFE NFC-e.
  - **Sangria** = retirada de dinheiro da gaveta para o cofre (diminui o saldo do caixa); **Suprimento** = entrada de troco na gaveta (aumenta o saldo).

## 2. Gourmet (Mesas, Comandas & Delivery iFood)
- **Problema real:** Restaurantes e lanchonetes não vendem na hora como um mercado — o cliente abre uma mesa/comanda, pede itens que vão para setores diferentes (**Cozinha** e **Bar**), paga 10% de serviço opcional e divide a conta. Além disso, pedidos de **iFood** chegam em paralelo.
- **Como funciona:** Cada mesa guarda sua lista de itens em `state.tables`. Ao fechar a conta, o sistema calcula 10% (opcional), permite dividir por N pessoas e envia o fechamento para a mesma função `registerSale()` do ERP — ou seja, **o estoque e o financeiro ficam 100% integrados**. No iFood, quando o pedido avança para `Concluído`, ele também gera faturamento e baixa estoque.

## 3. Estoque Multi-Filial & Curva ABC
- **Problema real:** Empresas com mais de uma loja (ex.: Matriz em Volta Redonda e Filial em Barra Mansa) precisam saber onde tem mercadoria sobrando para transferir sem perder venda, e quais produtos trazem mais dinheiro (**Curva ABC**).
- **Curva ABC (`computeABCCurve`):**
  - **Classe A:** produtos que somam os primeiros ~70% do faturamento (alta prioridade, nunca podem faltar).
  - **Classe B:** intermediários (~20% seguintes).
  - **Classe C:** menor giro/impacto (~10% restantes).

## 4. Produção & Ficha Técnica (OP / BOM)
- **Problema real:** Padarias, lanchonetes e pequenas indústrias compram insumos (pão, carne, queijo) que não são vendidos separados, e transformam isso no produto final (hambúrguer).
- **Como funciona:** A **Ficha Técnica (BOM — Bill of Materials)** lista quanto de cada insumo é necessário. Quando você emite uma **Ordem de Produção (OP)** de 5 unidades, o sistema verifica se há saldo de todos os insumos na filial ativa, **dá baixa nos insumos**, soma o custo real de produção e **dá entrada nas 5 unidades prontas**.

## 5. Saneamento Fiscal (NCM, CFOP, CSOSN, ICMS)
- **Problema real:** Se um produto está com código fiscal errado, a SEFAZ rejeita a nota na hora da venda ou a loja paga imposto a mais (por isso o E-Trade integra com IMendes / Acerto Fiscal).
- **Termos essenciais:**
  - **NCM** (*Nomenclatura Comum do Mercosul*): código de **8 dígitos** que classifica o produto.
  - **CFOP** (*Código Fiscal de Operações e Prestações*): diz a natureza da operação (`5102` venda de mercadoria adquirida; `5101` venda de produção própria; `5405` venda com Substituição Tributária).
  - **CSOSN**: código de tributação do **Simples Nacional** (`102` tributada sem permissão de crédito; `500` ICMS cobrado anteriormente por ST).
- **Como funciona:** `auditProductFiscal()` varre o catálogo e aponta divergências; `sanitizeCatalog()` corrige em lote usando a tabela de referência.

## 6. Financeiro & DRE (Demonstrativo de Resultado)
- **Problema real:** Vender muito não garante lucro. O gestor precisa ver o **DRE**:
  - `Receita Bruta - Descontos = Receita Líquida`
  - `Receita Líquida - CMV (Custo dos produtos vendidos) = Lucro Bruto`
  - `Lucro Bruto - Despesas Operacionais (Contas Pagas) = Resultado Líquido`
- **Contas a Pagar / Receber:** quando você baixa um título a pagar (ex.: energia elétrica), ele entra automaticamente nas despesas do DRE.

## 7. Módulo Bridge (Contingência Offline / Online)
- **Problema real:** Se a internet da loja cair no sábado lotado, o caixa **não pode parar**.
- **Como funciona:** Ao simular queda de link (`state.isOffline = true`), vendas e transferências continuam funcionando normalmente e entram em `state.bridgeQueue` (fila local persistida no `LocalStorage`). Quando o link volta, `syncQueue()` processa a fila, marca os cupons como sincronizados e registra tudo no log de replicação.

## 8. Modelagem Relacional (`database/schema.sql`)
- No protótipo web usamos `LocalStorage` para rodar direto no navegador (GitHub Pages), mas o arquivo `database/schema.sql` mostra exatamente como o mesmo sistema seria persistido em **PostgreSQL / SQL Server** com 9 tabelas normalizadas, chaves primárias/estrangeiras (`PRIMARY KEY`, `FOREIGN KEY`), `CHECK` constraints e queries reais com `INNER JOIN` e `SUM()`.
