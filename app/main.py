"""Backend FastAPI do SBDG Médio Piracicaba (PostgreSQL + PostGIS)."""

from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app.db import get_cursor

STATIC_DIR = Path(__file__).resolve().parent / "static"

app = FastAPI(
    title="SBDG Médio Piracicaba — Infraestrutura e Sistema Viário",
    description="Sistema de Banco de Dados Geográfico com PostGIS e Leaflet.",
    version="1.0.0",
)
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


class NovoEquipamento(BaseModel):
    nome: str = Field(..., min_length=2, max_length=150)
    tipo_osm: str = Field(default="social_facility", min_length=2, max_length=50)
    id_categoria: int = Field(..., ge=1, le=5)
    bairro_ou_localidade: Optional[str] = Field(default=None, max_length=120)
    operador: Optional[str] = Field(default=None, max_length=120)
    lat: float = Field(..., ge=-90, le=90)
    lon: float = Field(..., ge=-180, le=180)


@app.get("/")
def serve_index():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
def health():
    with get_cursor() as cur:
        cur.execute("SELECT version() AS pg_version, PostGIS_Lib_Version() AS postgis_version;")
        versions = cur.fetchone()
        cur.execute(
            """
            SELECT
                (SELECT COUNT(*) FROM municipio) AS municipios,
                (SELECT COUNT(*) FROM equipamento_urbano) AS equipamentos,
                (SELECT COUNT(*) FROM trecho_viario) AS trechos_viarios;
            """
        )
        counts = cur.fetchone()
    return {"status": "ok", **versions, "contagens": counts}


@app.get("/api/categorias")
def listar_categorias():
    with get_cursor() as cur:
        cur.execute("SELECT id_categoria, codigo, nome, descricao FROM categoria_equipamento ORDER BY id_categoria;")
        return cur.fetchall()


@app.get("/api/municipios")
def listar_municipios():
    sql = """
        WITH viario_mun AS (
            SELECT
                m.cod_ibge,
                ROUND(
                    COALESCE(
                        SUM(ST_Length(ST_Intersection(t.geom, m.geom)::geography) / 1000.0),
                        0
                    )::NUMERIC,
                    2
                )::FLOAT AS extensao_viaria_km
            FROM municipio m
            LEFT JOIN trecho_viario t ON ST_Intersects(t.geom, m.geom)
            GROUP BY m.cod_ibge
        )
        SELECT
            m.cod_ibge,
            m.nome,
            m.uf,
            m.regiao_imediata,
            m.area_km2::FLOAT AS area_km2,
            m.populacao_2022,
            COUNT(e.id_equipamento) AS total_equipamentos,
            ROUND(
                (COUNT(e.id_equipamento)::NUMERIC / NULLIF(m.populacao_2022, 0)) * 10000,
                2
            )::FLOAT AS equipamentos_por_10mil_hab,
            v.extensao_viaria_km,
            ST_AsGeoJSON(m.geom)::json AS geometry
        FROM municipio m
        JOIN viario_mun v ON v.cod_ibge = m.cod_ibge
        LEFT JOIN equipamento_urbano e ON e.cod_ibge = m.cod_ibge
        GROUP BY m.cod_ibge, m.nome, m.uf, m.regiao_imediata, m.area_km2,
                 m.populacao_2022, v.extensao_viaria_km, m.geom
        ORDER BY m.nome;
    """
    with get_cursor() as cur:
        cur.execute(sql)
        rows = cur.fetchall()

    features = [
        {
            "type": "Feature",
            "properties": {k: v for k, v in r.items() if k != "geometry"},
            "geometry": r["geometry"],
        }
        for r in rows
    ]
    return {"type": "FeatureCollection", "features": features}


@app.get("/api/equipamentos")
def listar_equipamentos(
    cod_ibge: Optional[int] = Query(default=None),
    id_categoria: Optional[int] = Query(default=None),
    q: Optional[str] = Query(default=None),
):
    filters = ["1=1"]
    params: list = []
    if cod_ibge is not None:
        filters.append("e.cod_ibge = %s")
        params.append(cod_ibge)
    if id_categoria is not None:
        filters.append("e.id_categoria = %s")
        params.append(id_categoria)
    if q and q.strip():
        filters.append("e.nome ILIKE %s")
        params.append(f"%{q.strip()}%")

    where_clause = " AND ".join(filters)
    sql = f"""
        SELECT
            e.id_equipamento,
            e.osm_id,
            e.nome,
            e.tipo_osm,
            e.id_categoria,
            c.codigo AS categoria_codigo,
            c.nome AS categoria_nome,
            e.cod_ibge,
            m.nome AS municipio_nome,
            e.bairro_ou_localidade,
            e.operador,
            ST_Y(e.geom) AS lat,
            ST_X(e.geom) AS lon,
            ST_AsGeoJSON(e.geom)::json AS geometry
        FROM equipamento_urbano e
        JOIN categoria_equipamento c ON c.id_categoria = e.id_categoria
        JOIN municipio m ON m.cod_ibge = e.cod_ibge
        WHERE {where_clause}
        ORDER BY e.nome;
    """
    with get_cursor() as cur:
        cur.execute(sql, params)
        rows = cur.fetchall()

    features = [
        {
            "type": "Feature",
            "properties": {k: v for k, v in r.items() if k != "geometry"},
            "geometry": r["geometry"],
        }
        for r in rows
    ]
    return {"type": "FeatureCollection", "features": features}


@app.get("/api/vias")
def listar_vias(
    classe_via: Optional[str] = Query(default=None),
    cod_ibge: Optional[int] = Query(default=None),
):
    filters = ["1=1"]
    params: list = []
    if classe_via:
        filters.append("t.classe_via = %s")
        params.append(classe_via.upper())
    if cod_ibge is not None:
        filters.append(
            "EXISTS (SELECT 1 FROM municipio m WHERE m.cod_ibge = %s AND ST_Intersects(t.geom, m.geom))"
        )
        params.append(cod_ibge)

    where_clause = " AND ".join(filters)
    sql = f"""
        SELECT
            t.id_trecho,
            t.codigo_rodovia,
            t.nome,
            t.classe_via,
            t.pavimentado,
            t.extensao_km::FLOAT AS extensao_km,
            ST_AsGeoJSON(t.geom)::json AS geometry
        FROM trecho_viario t
        WHERE {where_clause};
    """
    with get_cursor() as cur:
        cur.execute(sql, params)
        rows = cur.fetchall()

    features = [
        {
            "type": "Feature",
            "properties": {k: v for k, v in r.items() if k != "geometry"},
            "geometry": r["geometry"],
        }
        for r in rows
    ]
    return {"type": "FeatureCollection", "features": features}


@app.get("/api/analise/proximidade-rodovias")
def analise_proximidade_rodovias(
    distancia_m: int = Query(default=500, ge=50, le=5000),
    id_categoria: Optional[int] = Query(default=None),
):
    cat_filter = "AND e.id_categoria = %s" if id_categoria is not None else ""
    params_eq = [distancia_m] + ([id_categoria] if id_categoria is not None else [])

    sql_eq = f"""
        SELECT DISTINCT ON (e.id_equipamento)
            e.id_equipamento,
            e.nome,
            e.tipo_osm,
            c.nome AS categoria_nome,
            m.nome AS municipio_nome,
            COALESCE(t.codigo_rodovia, t.nome, t.classe_via) AS rodovia_proxima,
            ROUND(ST_Distance(e.geom::geography, t.geom::geography)::NUMERIC, 1)::FLOAT AS distancia_m,
            ST_Y(e.geom) AS lat,
            ST_X(e.geom) AS lon
        FROM equipamento_urbano e
        JOIN categoria_equipamento c ON c.id_categoria = e.id_categoria
        JOIN municipio m ON m.cod_ibge = e.cod_ibge
        JOIN trecho_viario t ON ST_DWithin(e.geom::geography, t.geom::geography, %s)
        WHERE t.classe_via IN ('MOTORWAY', 'TRUNK', 'PRIMARY')
          {cat_filter}
        ORDER BY e.id_equipamento, distancia_m ASC;
    """

    sql_corredor = """
        SELECT ST_AsGeoJSON(
            ST_Union(ST_Buffer(geom::geography, %s)::geometry)
        )::json AS geometry
        FROM trecho_viario
        WHERE classe_via IN ('MOTORWAY', 'TRUNK', 'PRIMARY');
    """

    with get_cursor() as cur:
        cur.execute(sql_eq, params_eq)
        equipamentos = cur.fetchall()
        cur.execute(sql_corredor, [distancia_m])
        corredor_row = cur.fetchone()

    equipamentos.sort(key=lambda x: x["distancia_m"])
    corredor_fc = {
        "type": "FeatureCollection",
        "features": (
            [{"type": "Feature", "properties": {"distancia_m": distancia_m}, "geometry": corredor_row["geometry"]}]
            if corredor_row and corredor_row["geometry"]
            else []
        ),
    }
    return {
        "distancia_m": distancia_m,
        "total_atendidos": len(equipamentos),
        "corredor": corredor_fc,
        "equipamentos": equipamentos,
    }


@app.get("/api/analise/ponto")
def analisar_ponto(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    id_categoria: Optional[int] = Query(default=None),
):
    cat_filter = "WHERE e.id_categoria = %s" if id_categoria is not None else ""

    with get_cursor() as cur:
        cur.execute(
            """
            SELECT cod_ibge, nome, regiao_imediata, populacao_2022
            FROM municipio
            WHERE ST_Within(ST_SetSRID(ST_MakePoint(%s, %s), 4674), geom)
            LIMIT 1;
            """,
            [lon, lat],
        )
        municipio = cur.fetchone()

        cur.execute(
            f"""
            SELECT
                e.id_equipamento,
                e.nome,
                e.tipo_osm,
                c.nome AS categoria_nome,
                m.nome AS municipio_nome,
                ST_Y(e.geom) AS lat,
                ST_X(e.geom) AS lon,
                ROUND(
                    ST_Distance(
                        e.geom::geography,
                        ST_SetSRID(ST_MakePoint(%s, %s), 4674)::geography
                    )::NUMERIC,
                    1
                )::FLOAT AS distancia_m
            FROM equipamento_urbano e
            JOIN categoria_equipamento c ON c.id_categoria = e.id_categoria
            JOIN municipio m ON m.cod_ibge = e.cod_ibge
            {cat_filter}
            ORDER BY distancia_m ASC
            LIMIT 5;
            """,
            [lon, lat] + ([id_categoria] if id_categoria is not None else []),
        )
        mais_proximos = cur.fetchall()

        cur.execute(
            """
            SELECT
                COALESCE(codigo_rodovia, nome, classe_via) AS rodovia,
                classe_via,
                ROUND(
                    ST_Distance(
                        geom::geography,
                        ST_SetSRID(ST_MakePoint(%s, %s), 4674)::geography
                    )::NUMERIC,
                    1
                )::FLOAT AS distancia_m
            FROM trecho_viario
            WHERE classe_via IN ('MOTORWAY', 'TRUNK', 'PRIMARY')
            ORDER BY distancia_m ASC
            LIMIT 1;
            """,
            [lon, lat],
        )
        rodovia_proxima = cur.fetchone()

    return {
        "ponto": {"lat": lat, "lon": lon},
        "municipio": municipio,
        "rodovia_principal_proxima": rodovia_proxima,
        "equipamentos_mais_proximos": mais_proximos,
    }


@app.post("/api/equipamentos", status_code=201)
def criar_equipamento(payload: NovoEquipamento):
    with get_cursor() as cur:
        # Valida pertinência espacial via ST_Within no PostGIS
        cur.execute(
            """
            SELECT cod_ibge, nome
            FROM municipio
            WHERE ST_Within(ST_SetSRID(ST_MakePoint(%s, %s), 4674), geom)
            LIMIT 1;
            """,
            [payload.lon, payload.lat],
        )
        mun = cur.fetchone()
        if not mun:
            raise HTTPException(
                status_code=400,
                detail="O ponto informado está fora dos 15 municípios do recorte (validação ST_Within).",
            )

        # Gera osm_id negativo sintético único para registros criados pela interface
        cur.execute("SELECT COALESCE(MIN(osm_id), 0) AS min_id FROM equipamento_urbano;")
        min_id = cur.fetchone()["min_id"]
        novo_osm_id = min(-1, min_id - 1)

        cur.execute(
            """
            INSERT INTO equipamento_urbano (
                osm_id, nome, tipo_osm, id_categoria, cod_ibge,
                bairro_ou_localidade, operador, geom
            )
            VALUES (
                %s, %s, %s, %s, %s, %s, %s,
                ST_SetSRID(ST_MakePoint(%s, %s), 4674)
            )
            RETURNING id_equipamento, osm_id, nome, cod_ibge;
            """,
            [
                novo_osm_id,
                payload.nome.strip(),
                payload.tipo_osm.strip().lower(),
                payload.id_categoria,
                mun["cod_ibge"],
                payload.bairro_ou_localidade.strip() if payload.bairro_ou_localidade else None,
                payload.operador.strip() if payload.operador else None,
                payload.lon,
                payload.lat,
            ],
        )
        criado = cur.fetchone()

    return {"mensagem": f"Equipamento cadastrado em {mun['nome']}.", "equipamento": criado}


@app.delete("/api/equipamentos/{id_equipamento}")
def remover_equipamento(id_equipamento: int):
    with get_cursor() as cur:
        cur.execute(
            "DELETE FROM equipamento_urbano WHERE id_equipamento = %s AND osm_id < 0 RETURNING id_equipamento;",
            [id_equipamento],
        )
        removido = cur.fetchone()
        if not removido:
            raise HTTPException(
                status_code=404,
                detail="Equipamento não encontrado ou pertence à carga original (apenas registros criados na interface podem ser removidos).",
            )
    return {"mensagem": "Equipamento removido com sucesso."}
