const CAT_COLORS = {
  1: "#dc2626", // Saúde
  2: "#2563eb", // Educação
  3: "#111827", // Segurança/Justiça
  4: "#7c3aed", // Transporte
  5: "#059669", // Serviços Públicos
};

const VIA_STYLES = {
  TRUNK: { color: "#b91c1c", weight: 3.4, opacity: 0.9 },
  PRIMARY: { color: "#ea580c", weight: 2.4, opacity: 0.85 },
  SECONDARY: { color: "#d97706", weight: 1.7, opacity: 0.8 },
  TERTIARY: { color: "#64748b", weight: 1.1, opacity: 0.7 },
};

const CARTO_API_KEY = "cb1_4ui1_1_4a1abb0c89654fb03784ad5e";

const map = L.map("map").setView([-19.62, -43.16], 10);

const baseCartoLight = L.tileLayer(
  `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?api_key=${CARTO_API_KEY}`,
  {
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    maxZoom: 19,
  }
).addTo(map);

const baseCartoVoyager = L.tileLayer(
  `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?api_key=${CARTO_API_KEY}`,
  {
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    maxZoom: 19,
  }
);

const baseCartoDark = L.tileLayer(
  `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?api_key=${CARTO_API_KEY}`,
  {
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    maxZoom: 19,
  }
);

const baseOSM = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution: "&copy; OpenStreetMap contributors",
  maxZoom: 19,
});

L.control
  .layers(
    {
      "CARTO Positron (Claro)": baseCartoLight,
      "CARTO Voyager (Detalhado)": baseCartoVoyager,
      "CARTO Dark Matter (Escuro)": baseCartoDark,
      OpenStreetMap: baseOSM,
    },
    null,
    { position: "topright" }
  )
  .addTo(map);

const layerMunicipios = L.geoJSON(null, { style: styleMunicipio, onEachFeature: onEachMunicipio }).addTo(map);
const layerCorredor = L.geoJSON(null, {
  style: { color: "#1d4ed8", weight: 1.5, fillColor: "#3b82f6", fillOpacity: 0.18 },
}).addTo(map);
const layerVias = L.geoJSON(null, {
  style: (f) => VIA_STYLES[f.properties.classe_via] || { color: "#64748b", weight: 1 },
  onEachFeature: onEachVia,
}).addTo(map);
const layerEquipamentos = L.geoJSON(null, {
  pointToLayer: (f, latlng) =>
    L.circleMarker(latlng, {
      radius: 6,
      fillColor: CAT_COLORS[f.properties.id_categoria] || "#475569",
      color: "#ffffff",
      weight: 1.3,
      fillOpacity: 0.92,
    }),
  onEachFeature: onEachEquipamento,
}).addTo(map);
const layerAnalisePonto = L.layerGroup().addTo(map);

let mapClickMode = null; // null | 'ponto' | 'cadastro'
let municipiosCache = [];

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getDensityColor(rate) {
  if (rate >= 15) return "#1e40af";
  if (rate >= 8) return "#3b82f6";
  if (rate >= 4) return "#93c5fd";
  if (rate > 0) return "#dbeafe";
  return "#f1f5f9";
}

function styleMunicipio(feature) {
  const coropletico = document.getElementById("chk-coropletico").checked;
  const p = feature.properties;
  if (coropletico) {
    return {
      color: "#334155",
      weight: 1.2,
      fillColor: getDensityColor(p.equipamentos_por_10mil_hab || 0),
      fillOpacity: 0.6,
    };
  }
  return {
    color: "#475569",
    weight: 1.2,
    fillColor: p.regiao_imediata === "João Monlevade" ? "#bae6fd" : "#bbf7d0",
    fillOpacity: 0.25,
  };
}

function onEachMunicipio(feature, layer) {
  const p = feature.properties;
  layer.bindPopup(`
    <strong>${escapeHtml(p.nome)} (${escapeHtml(p.uf)})</strong><br/>
    Código IBGE: ${p.cod_ibge}<br/>
    Região Imediata: ${escapeHtml(p.regiao_imediata)}<br/>
    População (2022): ${p.populacao_2022?.toLocaleString("pt-BR") ?? "—"}<br/>
    Área: ${p.area_km2} km² · Malha viária: ${p.extensao_viaria_km ?? 0} km<br/>
    Equipamentos: <strong>${p.total_equipamentos}</strong> (${p.equipamentos_por_10mil_hab ?? 0} / 10 mil hab.)
  `);
}

function onEachVia(feature, layer) {
  const p = feature.properties;
  const pav = p.pavimentado === true ? "Sim" : p.pavimentado === false ? "Não" : "Não informado";
  layer.bindPopup(`
    <strong>${escapeHtml(p.codigo_rodovia || p.nome || "Trecho viário")}</strong><br/>
    Nome: ${escapeHtml(p.nome || "—")}<br/>
    Classe: ${escapeHtml(p.classe_via)}<br/>
    Pavimentado: ${pav}<br/>
    Extensão: ${p.extensao_km} km
  `);
}

function onEachEquipamento(feature, layer) {
  const p = feature.properties;
  const btnDelete =
    p.osm_id < 0
      ? `<br/><button onclick="removerEquipamento(${p.id_equipamento})" style="margin-top:6px;padding:3px 8px;background:#dc2626;color:#fff;border:none;border-radius:4px;cursor:pointer;">Remover registro</button>`
      : "";
  layer.bindPopup(`
    <strong>${escapeHtml(p.nome)}</strong><br/>
    Categoria: ${escapeHtml(p.categoria_nome)} (${escapeHtml(p.tipo_osm)})<br/>
    Município: ${escapeHtml(p.municipio_nome)}<br/>
    Bairro: ${escapeHtml(p.bairro_ou_localidade || "—")}<br/>
    Operador: ${escapeHtml(p.operador || "—")}
    ${btnDelete}
  `);
}

async function fetchJSON(url, options) {
  const resp = await fetch(url, options);
  const data = await resp.json();
  if (!resp.ok) throw new Error(data.detail || "Erro na requisição");
  return data;
}

async function carregarStatus() {
  const data = await fetchJSON("/api/health");
  const c = data.contagens;
  document.getElementById("status-badges").innerHTML = `
    <span class="badge">PostGIS ${data.postgis_version}</span>
    <span class="badge">${c.municipios} municípios</span>
    <span class="badge">${c.equipamentos} equipamentos</span>
    <span class="badge">${c.trechos_viarios} trechos viários</span>
  `;
}

async function carregarCategorias() {
  const cats = await fetchJSON("/api/categorias");
  const selects = ["filtro-categoria", "corredor-cat", "ponto-cat", "cad-categoria"];
  selects.forEach((id) => {
    const sel = document.getElementById(id);
    cats.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.id_categoria;
      opt.textContent = c.nome;
      sel.appendChild(opt);
    });
  });
}

async function carregarMunicipios() {
  const fc = await fetchJSON("/api/municipios");
  municipiosCache = fc.features;
  layerMunicipios.clearLayers().addData(fc);
  map.fitBounds(layerMunicipios.getBounds(), { padding: [16, 16] });

  const sel = document.getElementById("filtro-municipio");
  const ranking = document.getElementById("ranking-municipios");
  ranking.innerHTML = "";

  const sorted = [...fc.features].sort(
    (a, b) => b.properties.total_equipamentos - a.properties.total_equipamentos
  );

  fc.features.forEach((f) => {
    const opt = document.createElement("option");
    opt.value = f.properties.cod_ibge;
    opt.textContent = f.properties.nome;
    sel.appendChild(opt);
  });

  sorted.forEach((f) => {
    const p = f.properties;
    const div = document.createElement("div");
    div.className = "result-item";
    div.innerHTML = `
      <strong>${escapeHtml(p.nome)} (${p.total_equipamentos} equip.)</strong>
      <span>Pop: ${p.populacao_2022?.toLocaleString("pt-BR")} · ${p.equipamentos_por_10mil_hab ?? 0}/10k hab · ${p.extensao_viaria_km ?? 0} km vias</span>
    `;
    div.onclick = () => {
      const bounds = L.geoJSON(f).getBounds();
      map.fitBounds(bounds, { padding: [25, 25] });
    };
    ranking.appendChild(div);
  });
}

async function carregarVias() {
  const classe = document.getElementById("filtro-classe-via").value;
  const mun = document.getElementById("filtro-municipio").value;
  const params = new URLSearchParams();
  if (classe) params.set("classe_via", classe);
  if (mun) params.set("cod_ibge", mun);
  const fc = await fetchJSON(`/api/vias?${params.toString()}`);
  layerVias.clearLayers().addData(fc);
}

async function carregarEquipamentos() {
  const mun = document.getElementById("filtro-municipio").value;
  const cat = document.getElementById("filtro-categoria").value;
  const q = document.getElementById("filtro-busca").value.trim();
  const params = new URLSearchParams();
  if (mun) params.set("cod_ibge", mun);
  if (cat) params.set("id_categoria", cat);
  if (q) params.set("q", q);
  const fc = await fetchJSON(`/api/equipamentos?${params.toString()}`);
  layerEquipamentos.clearLayers().addData(fc);
}

// Controle de abas
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    setMapClickMode(null);
  });
});

// Toggles de camadas
document.getElementById("chk-municipios").addEventListener("change", (e) => {
  e.target.checked ? map.addLayer(layerMunicipios) : map.removeLayer(layerMunicipios);
});
document.getElementById("chk-coropletico").addEventListener("change", () => {
  layerMunicipios.setStyle(styleMunicipio);
});
document.getElementById("chk-vias").addEventListener("change", (e) => {
  e.target.checked ? map.addLayer(layerVias) : map.removeLayer(layerVias);
});
document.getElementById("chk-equipamentos").addEventListener("change", (e) => {
  e.target.checked ? map.addLayer(layerEquipamentos) : map.removeLayer(layerEquipamentos);
});

document.getElementById("btn-aplicar-filtros").addEventListener("click", async () => {
  await Promise.all([carregarVias(), carregarEquipamentos()]);
  const munCod = document.getElementById("filtro-municipio").value;
  if (munCod) {
    const found = municipiosCache.find((f) => String(f.properties.cod_ibge) === String(munCod));
    if (found) map.fitBounds(L.geoJSON(found).getBounds(), { padding: [25, 25] });
  } else {
    map.fitBounds(layerMunicipios.getBounds(), { padding: [16, 16] });
  }
});

document.getElementById("btn-limpar-filtros").addEventListener("click", async () => {
  document.getElementById("filtro-municipio").value = "";
  document.getElementById("filtro-categoria").value = "";
  document.getElementById("filtro-classe-via").value = "";
  document.getElementById("filtro-busca").value = "";
  await Promise.all([carregarVias(), carregarEquipamentos()]);
  map.fitBounds(layerMunicipios.getBounds(), { padding: [16, 16] });
});

// Corredor rodoviário
const rangeCorredor = document.getElementById("corredor-dist");
rangeCorredor.addEventListener("input", () => {
  document.getElementById("corredor-dist-label").textContent = `${rangeCorredor.value} m`;
});

document.getElementById("btn-analisar-corredor").addEventListener("click", async () => {
  const dist = rangeCorredor.value;
  const cat = document.getElementById("corredor-cat").value;
  const params = new URLSearchParams({ distancia_m: dist });
  if (cat) params.set("id_categoria", cat);

  const res = await fetchJSON(`/api/analise/proximidade-rodovias?${params.toString()}`);
  layerCorredor.clearLayers().addData(res.corredor);

  const resumo = document.getElementById("corredor-resumo");
  resumo.classList.remove("hidden");
  resumo.innerHTML = `<strong>${res.total_atendidos}</strong> equipamentos localizados a até <strong>${res.distancia_m} m</strong> das rodovias TRUNK/PRIMARY.`;

  const lista = document.getElementById("corredor-lista");
  lista.innerHTML = "";
  res.equipamentos.forEach((eq) => {
    const div = document.createElement("div");
    div.className = "result-item";
    div.innerHTML = `
      <strong>${eq.nome}</strong>
      <span>${eq.categoria_nome} · ${eq.municipio_nome} · ${eq.distancia_m} m (${eq.rodovia_proxima})</span>
    `;
    div.onclick = () => map.setView([eq.lat, eq.lon], 15);
    lista.appendChild(div);
  });
});

document.getElementById("btn-limpar-corredor").addEventListener("click", () => {
  layerCorredor.clearLayers();
  document.getElementById("corredor-resumo").classList.add("hidden");
  document.getElementById("corredor-lista").innerHTML = "";
});

// Clique no mapa (Análise KNN ou Cadastro)
function setMapClickMode(mode) {
  mapClickMode = mode;
  const mapEl = document.getElementById("map");
  if (mode) {
    mapEl.classList.add("map-crosshair");
  } else {
    mapEl.classList.remove("map-crosshair");
  }
}

document.getElementById("btn-ativar-ponto").addEventListener("click", () => {
  setMapClickMode("ponto");
});

document.getElementById("btn-pegar-coord").addEventListener("click", () => {
  setMapClickMode("cadastro");
});

map.on("click", async (e) => {
  const { lat, lng } = e.latlng;
  if (mapClickMode === "cadastro") {
    document.getElementById("cad-lat").value = lat.toFixed(6);
    document.getElementById("cad-lon").value = lng.toFixed(6);
    setMapClickMode(null);
    return;
  }

  if (mapClickMode === "ponto") {
    const cat = document.getElementById("ponto-cat").value;
    const params = new URLSearchParams({ lat: lat.toFixed(6), lon: lng.toFixed(6) });
    if (cat) params.set("id_categoria", cat);

    const res = await fetchJSON(`/api/analise/ponto?${params.toString()}`);
    layerAnalisePonto.clearLayers();
    L.marker([lat, lng]).addTo(layerAnalisePonto).bindPopup("Ponto consultado").openPopup();

    const box = document.getElementById("ponto-resultado");
    box.classList.remove("hidden");
    const munTxt = res.municipio
      ? `${res.municipio.nome} (${res.municipio.regiao_imediata})`
      : "Fora dos 15 municípios do recorte";
    const rodTxt = res.rodovia_principal_proxima
      ? `${res.rodovia_principal_proxima.rodovia} (${res.rodovia_principal_proxima.distancia_m} m)`
      : "—";
    box.innerHTML = `
      <strong>Município (ST_Within):</strong> ${munTxt}<br/>
      <strong>Rodovia principal mais próxima:</strong> ${rodTxt}
    `;

    const lista = document.getElementById("ponto-lista");
    lista.innerHTML = "";
    res.equipamentos_mais_proximos.forEach((eq) => {
      L.polyline([[lat, lng], [eq.lat, eq.lon]], {
        color: "#7c3aed",
        weight: 2,
        dashArray: "5, 5",
      }).addTo(layerAnalisePonto);

      const div = document.createElement("div");
      div.className = "result-item";
      div.innerHTML = `
        <strong>${eq.nome} (${eq.distancia_m} m)</strong>
        <span>${eq.categoria_nome} · ${eq.municipio_nome}</span>
      `;
      div.onclick = () => map.setView([eq.lat, eq.lon], 15);
      lista.appendChild(div);
    });
  }
});

// Cadastro de equipamento
document.getElementById("form-cadastro").addEventListener("submit", async (e) => {
  e.preventDefault();
  const feedback = document.getElementById("cad-feedback");
  feedback.classList.remove("hidden", "error");

  const payload = {
    nome: document.getElementById("cad-nome").value,
    id_categoria: parseInt(document.getElementById("cad-categoria").value, 10),
    tipo_osm: document.getElementById("cad-tipo").value,
    bairro_ou_localidade: document.getElementById("cad-bairro").value || null,
    operador: document.getElementById("cad-operador").value || null,
    lat: parseFloat(document.getElementById("cad-lat").value),
    lon: parseFloat(document.getElementById("cad-lon").value),
  };

  try {
    const res = await fetchJSON("/api/equipamentos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    feedback.textContent = res.mensagem;
    await Promise.all([carregarStatus(), carregarEquipamentos(), carregarMunicipios()]);
    map.setView([payload.lat, payload.lon], 14);
  } catch (err) {
    feedback.classList.add("error");
    feedback.textContent = err.message;
  }
});

window.removerEquipamento = async function (id) {
  await fetchJSON(`/api/equipamentos/${id}`, { method: "DELETE" });
  await Promise.all([carregarStatus(), carregarEquipamentos(), carregarMunicipios()]);
};

// Inicialização
(async function init() {
  await Promise.all([carregarStatus(), carregarCategorias(), carregarMunicipios()]);
  await Promise.all([carregarVias(), carregarEquipamentos()]);
})();
