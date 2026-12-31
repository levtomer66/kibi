"use client";
import { useEffect, useRef, useState } from "react";
import * as maplibre from "maplibre-gl";
import { kind, kindColor, kindName } from "@/lib/client";
import type { Box } from "@/lib/http";
import type { Stop, Trip, Vehicle } from "@/lib/types";

const STYLE = process.env.NEXT_PUBLIC_MAP_STYLE ?? "https://tiles.openfreemap.org/styles/bright";
const empty = { type: "FeatureCollection" as const, features: [] };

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
  const latest = useRef(props);
  latest.current = props;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    maplibre.setWorkerUrl("/maplibre-worker.mjs");
    const m = new maplibre.Map({
      container: holder.current!, style: STYLE, center: [34.7818, 32.0753], zoom: 14.5,
      minZoom: 6, attributionControl: false /* credits are shown by the page */, dragRotate: false, pitchWithRotate: false,
    });
    map.current = m;
    m.touchZoomRotate.disableRotation();
    const report = () => {
      const b = m.getBounds(), c = m.getCenter();
      latest.current.onMove({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() }, m.getZoom(), { lat: c.lat, lon: c.lng });
    };
    m.on("load", () => {
      for (const layer of m.getStyle().layers) {
        if (layer.type !== "symbol") continue;
        const text = JSON.stringify(layer.layout?.["text-field"] ?? "");
        if (text.includes("name")) m.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name:he"], ["get", "name"]]);
      }
      m.addSource("route", { type: "geojson", data: empty });
      m.addSource("stops", { type: "geojson", data: empty });
      m.addLayer({ id: "route-case", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#fff", "line-width": 9 } });
      m.addLayer({ id: "route-ride", type: "line", source: "route", filter: ["!", ["get", "walk"]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": 5 } });
      m.addLayer({ id: "route-walk", type: "line", source: "route", filter: ["get", "walk"], layout: { "line-cap": "round" }, paint: { "line-color": ["get", "color"], "line-width": 4, "line-dasharray": [0.1, 2] } });
      m.addLayer({ id: "stops", type: "circle", source: "stops", paint: {
        "circle-radius": ["case", ["get", "active"], 10, 6], "circle-color": ["case", ["get", "active"], "#f2b705", "#fff"],
        "circle-stroke-color": "#12263f", "circle-stroke-width": 2.5 } });
      // An invisible larger circle makes stops easy to hit with a thumb.
      m.addLayer({ id: "stops-touch", type: "circle", source: "stops", paint: { "circle-radius": 18, "circle-opacity": 0 } });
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
    return () => { m.remove(); map.current = null; markers.current.clear(); meMarker.current = null; };
  }, []);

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
    (map.current!.getSource("stops") as maplibre.GeoJSONSource).setData({ type: "FeatureCollection", features: shown.map((s) => ({
      type: "Feature", properties: { id: s.id, active: s.id === stop?.id }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } })) });
  }, [ready, stops, stop]);

  useEffect(() => {
    if (!ready) return;
    const source = map.current!.getSource("route") as maplibre.GeoJSONSource;
    if (!trip) { source.setData(empty); return; }
    source.setData({ type: "FeatureCollection", features: trip.legs.filter((l) => l.path.length > 1).map((l) => ({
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
