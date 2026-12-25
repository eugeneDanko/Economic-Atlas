// Static atlas v0.1. The reader accepts a URL directory or an injected JSON loader.
export async function openAtlas(base, read = async url => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  return response.json();
}) {
  const get = name => read(new URL(name, base));
  const manifest = await get("manifest.json");
  if (manifest.version !== "0.1") throw new Error("Unsupported atlas version");
  const profiles = await get(manifest.profiles);
  const children = new Map();
  for (const [id, item] of Object.entries(profiles)) {
    if (!children.has(item.parentId)) children.set(item.parentId, []);
    children.get(item.parentId).push(id);
  }
  const cache = new Map();
  function cached(name) {
    if (!cache.has(name)) cache.set(name, get(name).catch(error => {
      cache.delete(name);
      throw error;
    }));
    return cache.get(name);
  }
  function select(id, year = null) {
    if (!Object.hasOwn(profiles, id)) throw new RangeError("Unknown atlas ID");
    const item = profiles[id];
    const path = [];
    for (let k = id; k; k = profiles[k].parentId) {
      const current = profiles[k];
      path.unshift({id:k, label:current.annual?.[year]?.label ?? current.label});
    }
    const latest = year === null;
    const selected = year ?? manifest.years.at(-1);
    const annual = item.annual?.[selected] ?? null;
    const indicators = Object.fromEntries(Object.entries(item.indicators ?? {})
      .filter(([, value]) => latest || value.year === year));
    const peers = children.get(item.parentId) ?? [];
    let comparison = [];
    if (item.kind === "settlement" && item.rank && profiles[item.parentId].inhabited > 1) {
      const ordered = peers.filter(k => profiles[k].rank)
        .sort((a,b) => profiles[a].rank - profiles[b].rank);
      comparison = ordered.slice(0,5);
      if (!comparison.includes(id)) comparison[4] = id;
    }
    const childIds = children.get(id) ?? [];
    const ranking = item.kind === "region" && annual
      ? [...childIds].sort((a,b) => profiles[b].annual[selected].areaPer1000 -
                                     profiles[a].annual[selected].areaPer1000)
      : [];
    return {
      id, path, childIds, comparison, ranking, annual, indicators,
      annualYear: annual ? selected : null,
      series: item.annual ? manifest.years.map(y => ({year:y, ...item.annual[y]})) : [],
      formats: selected === manifest.dates.formats ? item.formats ?? null : null,
      reach: item.kind === "store" && manifest.reach
        ? async () => (await cached(manifest.reach)).records[id] : null,
      competition: item.kind === "store" && manifest.competition
        ? async () => (await cached(manifest.competition)).records[id] : null,
      closure: manifest.closure && (latest || year === manifest.dates.closure)
        && item.kind === "store" ? async () => {
          const data = await cached(manifest.closure);
          const groupId = data.units[id];
          return {groupId, year:data.year, thresholds:data.thresholds, ...data.groups[groupId]};
        } : null,
      finance: manifest.finance && (latest || year === manifest.dates.finance)
        && ["store","municipality","region"].includes(item.kind) ? async () => {
          const data = await cached(manifest.finance);
          const groupId = data.units[id];
          const values = item.kind === "store" ? {groupId, ...data.groups[groupId]} : data.territories[id];
          return {...values, year:data.year, assumptions:data.assumptions};
        } : null,
      labor: manifest.labor && (latest || year === manifest.dates.labor)
        && ["store","municipality","region"].includes(item.kind) ? async () => {
          const data = await cached(manifest.labor);
          if (item.kind !== "store") return data.territories[id];
          const groupId = data.units[id];
          const group = data.groups[groupId];
          return {groupId, ...group, wageReference:data.territories[group.municipality].reference[group.wageScope]};
        } : null,
      demand: manifest.demand && (latest || year === manifest.dates.demand)
        && ["store","municipality","settlement"].includes(item.kind) ? async () => {
          const d = await cached(manifest.demand);
          if (item.kind === "municipality") return d.municipalities[id];
          if (item.kind === "settlement") return d.settlements[id] ?? null;
          const groupId = d.units[id];
          return {groupId, ...d.groups[groupId]};
        } : null,
      area: item.kind === "store" && manifest.area ? async () => {
        const layer = await cached(manifest.area);
        const record = layer.records[id];
        return {...record, municipalityFormat:layer.controls[record.control],
          networkReference:layer.networkReferences[record.network] ?? null,
          year:layer.year, snapshot:layer.snapshot, scenarioShare:layer.share};
      } : null,
      scenario: manifest.scenarios[id] && (latest || year === 2025)
        ? () => cached(manifest.scenarios[id]) : null,
      profile:item,
    };
  }
  return {
    manifest, profiles, select, regions:children.get(null),
    layer(kind) {
      if (!Object.hasOwn(manifest.layers, kind)) throw new RangeError("Unknown layer");
      return cached(manifest.layers[kind]);
    },
  };
}
