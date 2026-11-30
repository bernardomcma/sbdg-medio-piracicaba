# SBDG Médio Piracicaba — Sistema de Banco de Dados Geográfico

Sistema Web GIS desenvolvido como **Projeto Prático (Trabalho Final)** da disciplina **CSI803 — Banco de Dados Geográficos** (UFOP / ICEA / DECSI), utilizando **PostgreSQL 16 + PostGIS 3.4**, **FastAPI (Python)** e **Leaflet.js**.

**Participantes:**
- **Bernardo Martins da Costa Silva** — Matrícula: `24.1.8110`
- **Túlio de Paula Santos Dias** — Matrícula: `25.2.8031`

---

## Problema Abordado

Gestores públicos e cidadãos dos **15 municípios** das Regiões Geográficas Imediatas de **João Monlevade** e **Itabira** (MG) necessitam visualizar e analisar a distribuição territorial dos equipamentos públicos (saúde, educação, segurança, transporte e serviços comunitários) em relação à rede viária regional e à população residente, identificando lacunas de atendimento, proximidade às rodovias principais e acessibilidade local.

---

## Funcionalidades do Sistema

1. **Mapa Interativo Multicamas (`ST_AsGeoJSON`):**
   - Camada de **Municípios** (15 polígonos `MultiPolygon` do IBGE), com modo coroplético por taxa de equipamentos a cada 10 mil habitantes.
   - Camada de **Rede Viária** (2.001 trechos `MultiLineString` do OpenStreetMap) estilizada por hierarquia (`TRUNK`, `PRIMARY`, `SECONDARY`, `TERTIARY`).
   - Camada de **Equipamentos Urbanos** (163 pontos `Point` do OpenStreetMap) coloridos por categoria temática.
2. **Filtros Espaciais e Temáticos:**
   - Filtragem por município (`cod_ibge` e `ST_Intersects` para vias), categoria, classe viária e busca por nome.
3. **Análise de Corredor Rodoviário (`ST_DWithin` + `ST_Buffer`):**
   - Calcula dinamicamente no PostGIS o corredor de proximidade (100 m a 3.000 m) ao redor das rodovias `TRUNK` e `PRIMARY`, desenhando o polígono de influência no mapa e listando os equipamentos atendidos com distância geodésica em metros.
4. **Consulta de Acessibilidade por Ponto (KNN `<->` + `ST_Within`):**
   - Ao clicar em qualquer ponto do mapa, identifica o município continente, a rodovia principal mais próxima e os 5 equipamentos urbanos mais próximos, traçando as linhas de conexão no mapa.
5. **Cadastro de Novos Equipamentos com Validação Espacial:**
   - Permite inserir novos equipamentos pela interface gráfica; o PostGIS valida automaticamente via `ST_Within` se a coordenada pertence a um dos 15 municípios do recorte e atribui `cod_ibge`.

---

## Como Executar (Recomendado: Docker Compose)

Requisitos: **Docker** e **Docker Compose**.

```powershell
# 1. Na raiz do projeto, subir o PostGIS + aplicação Web GIS
docker compose up -d --build
```

Na primeira execução, o PostgreSQL/PostGIS executa automaticamente `sql/01_schema.sql` e `sql/02_dados.sql`.

- **Interface Web GIS:** acesse [http://localhost:8000](http://localhost:8000)
- **Documentação interativa da API (Swagger):** [http://localhost:8000/docs](http://localhost:8000/docs)

Para encerrar:
```powershell
docker compose down
```

---

## Estrutura do Projeto

```text
sbdg-medio-piracicaba/
├── README.md
├── Dockerfile
├── docker-compose.yml
├── requirements.txt
├── sql/
│   ├── 01_schema.sql          # Extensão PostGIS, tabelas, restrições e índices GiST
│   └── 02_dados.sql           # Carga completa (2.179 feições espaciais + 5 categorias)
├── app/
│   ├── db.py                  # Conexão psycopg2 com o PostGIS
│   ├── main.py                # API REST espacial (FastAPI)
│   └── static/
│       ├── index.html         # Interface Web GIS (Leaflet)
│       ├── styles.css         # Estilos
│       └── app.js             # Camadas, filtros e análises espaciais
└── docs/
    ├── relatorio_final_abnt.tex
    ├── relatorio_final_abnt.pdf
    └── roteiro_apresentacao.md
```
