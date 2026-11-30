# Roteiro de Apresentação / Vídeo (Máximo: 10 minutos)

**Participantes:** Bernardo Martins da Costa Silva (24.1.8110) e Túlio de Paula Santos Dias (25.2.8031)  
**Disciplina:** CSI803 — Banco de Dados Geográficos (UFOP)

---

## 1. Abertura e Definição do Problema (1 min 30 s)
- Apresentar os integrantes e o nome do sistema: **SBDG Médio Piracicaba**.
- Explicar o problema: analisar a cobertura e a acessibilidade espacial de equipamentos públicos (saúde, educação, segurança, transporte e serviços comunitários) nos **15 municípios** das Regiões Geográficas Imediatas de João Monlevade e Itabira (MG), cruzando com a malha viária principal e a população do Censo 2022.

## 2. Arquitetura e Banco de Dados Espacial (2 min)
- Mostrar que **não** há acesso via CLI/interface do SGBD: o sistema é uma aplicação Web GIS completa.
- Explicar rapidamente a arquitetura:
  - **PostgreSQL 16 + PostGIS 3.4** (`EPSG:4674` SIRGAS 2000, índices `GiST`, `ST_IsValid`, FK/PK).
  - **FastAPI (Python)** executando consultas espaciais reais (`ST_AsGeoJSON`, `ST_Within`, `ST_Intersects`, `ST_DWithin`, `ST_Buffer`, operador KNN `<->`).
  - **Leaflet.js** renderizando os mapas interativos no navegador (`http://localhost:8000`).

## 3. Demonstração Ao Vivo da Aplicação (5 min)
1. **Camadas e Mapa Coroplético:** mostrar os 15 municípios, ligar/desligar vias e equipamentos, clicar em popups e ativar o modo *Colorir por equipamentos / 10 mil hab.* para destacar disparidades regionais.
2. **Filtros Dinâmicos:** filtrar por município (ex.: *João Monlevade* ou *Itabira*), categoria (ex.: *Saúde*) e hierarquia viária (`TRUNK`).
3. **Análise de Corredor Rodoviário:** ir na aba **Corredor**, ajustar o raio para `500 m` (e depois `1000 m`), filtrar por *Saúde* e clicar em **Calcular Corredor** — mostrar o buffer azul desenhado no mapa e a lista com distâncias exatas.
4. **Análise de Ponto (KNN):** ir na aba **Ponto (KNN)**, clicar em **Ativar Clique no Mapa** e clicar em um ponto rural ou urbano — mostrar o município identificado por `ST_Within`, a rodovia mais próxima e as 5 linhas tracejadas até os equipamentos mais próximos.
5. **Cadastro com Validação Espacial:** ir na aba **Cadastrar**, selecionar um ponto no mapa, preencher um equipamento de teste (ex.: *UBS Teste*), salvar no PostGIS e mostrar que ele aparece imediatamente no mapa (e testar um ponto fora do recorte para mostrar a rejeição pelo `ST_Within`). Depois remover o registro de teste pelo popup.

## 4. Conclusão (1 min 30 s)
- Resumir como o SBDG resolve o problema proposto com dados reais (IBGE + OpenStreetMap) e reprodutibilidade via `docker compose up -d --build`.
