"use client";
import { useEffect, useRef, useState } from "react";
import * as maplibre from "maplibre-gl";
import type { FeatureCollection } from "geojson";
import { kind, kindColor, kindName } from "@/lib/client";
import { onTheme, themeNow } from "@/lib/theme";
import type { Box } from "@/lib/http";
import type { Stop, Trip, Vehicle } from "@/lib/types";

const fixedStyle = process.env.NEXT_PUBLIC_MAP_STYLE;
const styleUrl = (dark: boolean) => fixedStyle ?? `https://tiles.openfreemap.org/styles/${dark ? "dark" : "positron"}`;
type Shapes = FeatureCollection;
const empty: Shapes = { type: "FeatureCollection", features: [] };

/** Our own layers, drawn above the background map in both themes. */
const ownLayers: maplibre.LayerSpecification[] = [
  { id: "route-case", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#fff", "line-width": 9 } },
  { id: "route-ride", type: "line", source: "route", filter: ["!", ["get", "walk"]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": 5 } },
  { id: "route-walk", type: "line", source: "route", filter: ["get", "walk"], layout: { "line-cap": "round" }, paint: { "line-color": ["get", "color"], "line-width": 4, "line-dasharray": [0.1, 2] } },
  { id: "stops", type: "circle", source: "stops", paint: {
    "circle-radius": ["case", ["get", "active"], 10, 6], "circle-color": ["case", ["get", "active"], "#ff6a45", "#fff"],
    "circle-stroke-color": "#12302f", "circle-stroke-width": 2.5 } },
  // An invisible larger circle makes stops easy to hit with a thumb.
  { id: "stops-touch", type: "circle", source: "stops", paint: { "circle-radius": 18, "circle-opacity": 0 } },
];

/** OpenFreeMap's dark style is nearly black on black. These colours make its streets, water and railways visible. */
const darkColors: Record<string, string> = {
  background: "#122324", water: "#0c3a47", waterway: "#0c3a47", building: "#1a2f30",
  landcover_wood: "#17362c", landuse_park: "#17362c", landuse_residential: "#122324",
  "aeroway-area": "#1a2f30", "aeroway-runway": "#2b4445", "aeroway-taxiway": "#2b4445", road_area_pier: "#122324", road_pier: "#122324",
  highway_path: "#294142", highway_minor: "#2f4a4b", highway_major_inner: "#3a5859", highway_major_subtle: "#3a5859", highway_major_casing: "#1a2f30",
  highway_motorway_inner: "#4a6b6c", highway_motorway_subtle: "#4a6b6c", highway_motorway_casing: "#1a2f30",
  railway: "#5d7f7f", railway_minor: "#5d7f7f", railway_transit: "#5d7f7f",
};

/** The light map in the colours of the app. Its many layers are told apart by what they draw. */
function lightColor(l: maplibre.LayerSpecification): string | null {
  const what = "source-layer" in l ? l["source-layer"] : undefined;
  if (l.type === "background") return "#eaf2f1";
  if (l.type === "fill") return what === "water" ? "#bbdde0" : what === "park" || what === "landcover" ? "#d3e8dc" : what === "building" ? "#dfeae9" : "#eaf2f1";
  if (l.type === "line" && what === "waterway") return "#bbdde0";
  if (l.type === "line" && what === "transportation") return /rail/.test(l.id) ? "#9db8b5" : /casing/.test(l.id) ? "#cfe0de" : "#fff";
  return null;
}

/** Prepares a downloaded style: Hebrew names, plus our own layers. A new style replaces everything on the map, so they go in with it. */
function prepare(style: maplibre.StyleSpecification, own: { route: Shapes; stops: Shapes }, theme: "light" | "dark" | null): maplibre.StyleSpecification {
  const layers = style.layers.map((original): maplibre.LayerSpecification => {
    let layer = original;
    if (theme) {
      const color = theme === "dark" ? darkColors[layer.id] : lightColor(layer);
      if (color) layer = { ...layer, paint: { ...layer.paint, [`${layer.type}-color`]: color } } as maplibre.LayerSpecification;
      if (layer.type === "symbol") layer = { ...layer, paint: { ...layer.paint, "text-color": theme === "dark" ? "#d3e2e0" : "#3d5a58", "text-halo-color": theme === "dark" ? "#0c1a1b" : "#f4f8f7", "text-halo-width": 1.5 } };
    }
    if (layer.type !== "symbol" || !JSON.stringify(layer.layout?.["text-field"] ?? "").includes("name")) return layer;
    return { ...layer, layout: { ...layer.layout, "text-field": ["coalesce", ["get", "name:he"], ["get", "name"]] } };
  });
  return { ...style, layers: [...layers, ...ownLayers],
    sources: { ...style.sources, route: { type: "geojson", data: own.route }, stops: { type: "geojson", data: own.stops } } };
}

type Props = {
  focus: { lat: number; lon: number; zoom: number } | null;
  me: { lat: number; lon: number } | null;
  stops: Stop[]; stop: Stop | null; vehicles: Vehicle[]; trip: Trip | null; fitLine: string | null;
  onMove: (box: Box, zoom: number, center: { lat: number; lon: number }) => void;
  onStop: (s: Stop) => void; onVehicle: (v: Vehicle) => void;
};

export default function MapView(props: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const map = useRef<maplibre.Map | null>(null);
  const markers = useRef(new Map<string, maplibre.Marker>());
  const meMarker = useRef<maplibre.Marker | null>(null);
  const fitted = useRef<string | null>(null);
  const shapes = useRef({ route: empty, stops: empty });
  const latest = useRef(props);
  latest.current = props;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    maplibre.setWorkerUrl("/maplibre-worker.mjs");
    const isDark = () => themeNow() === "dark";
    const themed = (dark: boolean): maplibre.TransformStyleFunction => (_, next) => prepare(next, shapes.current, fixedStyle ? null : dark ? "dark" : "light");
    const m = new maplibre.Map({
      container: holder.current!, style: styleUrl(isDark()), transformStyle: themed(isDark()), center: [34.7818, 32.0753], zoom: 14.5,
      minZoom: 6, locale: { "Map.Title": "מפה" }, attributionControl: false /* credits are shown by the page */, dragRotate: false, pitchWithRotate: false,
    });
    map.current = m;
    m.touchZoomRotate.disableRotation();
    const report = () => {
      const b = m.getBounds(), c = m.getCenter();
      latest.current.onMove({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() }, m.getZoom(), { lat: c.lat, lon: c.lng });
    };
    m.on("load", () => {
      setReady(true);
      report();
    });
    m.on("click", "stops-touch", (e) => {
      const near = [...(e.features ?? [])].sort((a, b) => dist(a) - dist(b))[0];
      function dist(f: maplibre.MapGeoJSONFeature) {
        const [x, y] = (f.geometry as { coordinates: number[] }).coordinates;
        return (x - e.lngLat.lng) ** 2 + (y - e.lngLat.lat) ** 2;
      }
      const s = latest.current.stops.find((x) => x.id === near?.properties.id);
      if (s) latest.current.onStop(s);
    });
    m.on("mouseenter", "stops-touch", () => { m.getCanvas().style.cursor = "pointer"; });
    m.on("mouseleave", "stops-touch", () => { m.getCanvas().style.cursor = ""; });
    m.on("moveend", report);
    let drawn = isDark();
    const follow = () => { if (drawn === isDark()) return; drawn = isDark(); if (!fixedStyle) m.setStyle(styleUrl(isDark()), { transformStyle: themed(isDark()) }); };
    const unfollow = onTheme(follow);
    // Without a connection the background never arrived, so ask for it again.
    const retry = () => { if (!m.isStyleLoaded()) m.setStyle(styleUrl(isDark()), { transformStyle: themed(isDark()) }); };
    window.addEventListener("online", retry);
    return () => { window.removeEventListener("online", retry); unfollow(); m.remove(); map.current = null; markers.current.clear(); meMarker.current = null; };
  }, []);

  /** Kept in `shapes` too, so that a style loaded later starts with the same stops and route. */
  const draw = (id: "route" | "stops", data: Shapes) => {
    shapes.current[id] = data;
    map.current?.getSource<maplibre.GeoJSONSource>(id)?.setData(data);
  };

  const { focus, me, stops, stop, vehicles, trip, fitLine } = props;

  useEffect(() => {
    if (focus) map.current?.easeTo({ center: [focus.lon, focus.lat], zoom: focus.zoom, duration: 600,
      offset: window.innerWidth < 760 ? [0, -Math.round(window.innerHeight * 0.18)] : [0, 0] });
  }, [focus]);

  useEffect(() => {
    if (!me || !map.current) return;
    if (!meMarker.current) {
      const el = document.createElement("div");
      el.className = "me";
      meMarker.current = new maplibre.Marker({ element: el }).setLngLat([me.lon, me.lat]).addTo(map.current);
    } else meMarker.current.setLngLat([me.lon, me.lat]);
  }, [me]);

  useEffect(() => {
    if (!ready) return;
    const shown = stop && !stops.some((s) => s.id === stop.id) ? [...stops, stop] : stops;
    draw("stops", { type: "FeatureCollection", features: shown.map((s) => ({
      type: "Feature", properties: { id: s.id, active: s.id === stop?.id }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } })) });
  }, [ready, stops, stop]);

  useEffect(() => {
    if (!ready) return;
    if (!trip) { draw("route", empty); return; }
    draw("route", { type: "FeatureCollection", features: trip.legs.filter((l) => l.path.length > 1).map((l) => ({
      type: "Feature", properties: { walk: l.mode === "WALK", color: kindColor[kind(l.mode)] }, geometry: { type: "LineString", coordinates: l.path } })) });
    const points = trip.legs.flatMap((l) => l.path);
    if (!points.length) return;
    const b = new maplibre.LngLatBounds(points[0], points[0]);
    points.forEach((p) => b.extend(p));
    const wide = window.innerWidth >= 760;
    map.current!.fitBounds(b, { duration: 600, maxZoom: 16, padding: wide ? 70 : { top: 60, left: 40, right: 40, bottom: Math.round(window.innerHeight * 0.56) } });
  }, [ready, trip]);

  useEffect(() => {
    if (!map.current) return;
    const seen = new Set<string>();
    for (const v of vehicles.slice(0, 200)) {
      seen.add(v.id);
      let marker = markers.current.get(v.id);
      if (!marker) {
        const el = document.createElement("button");
        el.className = "bus";
        el.innerHTML = "<i></i><b></b>";
        marker = new maplibre.Marker({ element: el }).setLngLat([v.lon, v.lat]).addTo(map.current);
        markers.current.set(v.id, marker);
      } else marker.setLngLat([v.lon, v.lat]);
      const el = marker.getElement();
      el.onclick = (e) => { e.stopPropagation(); latest.current.onVehicle(v); };
      const k = kind(v.mode);
      el.setAttribute("aria-label", v.line ? `${kindName[k]} קו ${v.line}` : kindName[k]);
      el.classList.toggle("rail", k === "rail"); el.classList.toggle("tram", k === "tram");
      // Positions normally arrive about 8 minutes late. Grey means later than that.
      el.classList.toggle("old", Date.now() - Date.parse(v.recordedAt) > 600000);
      el.querySelector("b")!.textContent = v.line || (k === "bus" ? "•" : kindName[k]);
      const arrow = el.querySelector("i")!;
      arrow.style.display = v.bearing === null ? "none" : "";
      arrow.style.transform = `rotate(${v.bearing ?? 0}deg)`;
    }
    for (const [id, m] of markers.current) if (!seen.has(id)) { m.remove(); markers.current.delete(id); }
  }, [vehicles, ready]);

  // When the rider picks a line, zoom out once so that its buses are in view.
  useEffect(() => {
    if (!fitLine) { fitted.current = null; return; }
    if (!ready || fitted.current === fitLine || !vehicles.length || vehicles.some((v) => v.lineRef !== fitLine)) return;
    fitted.current = fitLine;
    const points = vehicles.map((v): [number, number] => [v.lon, v.lat]);
    if (stop) points.push([stop.lon, stop.lat]);
    const b = new maplibre.LngLatBounds(points[0], points[0]);
    points.forEach((p) => b.extend(p));
    const wide = window.innerWidth >= 760;
    map.current!.fitBounds(b, { duration: 600, maxZoom: 15, padding: wide ? 70 : { top: 150, left: 40, right: 40, bottom: Math.round(window.innerHeight * 0.58) } });
  }, [ready, vehicles, fitLine, stop]);

  return <div ref={holder} className="map" />;
}
