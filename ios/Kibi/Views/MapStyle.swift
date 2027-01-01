import Foundation
import MapLibre

/// The background map of OpenFreeMap, in the colours of the app and with Hebrew names. The same changes as in components/MapView.tsx.
enum MapStyle {
    /// Shown at once, so that stops and buses do not wait for the background, and when there is no connection.
    static func plain(dark: Bool) -> String { #"{"version":8,"sources":{},"layers":[{"id":"background","type":"background","paint":{"background-color":"\#(dark ? "#122324" : "#eaf2f1")"}}]}"# }

    private static func kept(_ dark: Bool) -> URL { .cachesDirectory.appending(path: "map-\(dark ? "dark" : "light").json") }

    /// Downloads and prepares the style. Without a connection the last one is used, with the parts of the map that the phone still has.
    static func load(dark: Bool) async -> String? {
        #if DEBUG
        if let test = ProcessInfo.processInfo.environment["KIBI_MAP_STYLE"] { return test.isEmpty ? nil : try? String(contentsOf: URL(string: test)!, encoding: .utf8) }
        #endif
        let url = URL(string: "https://tiles.openfreemap.org/styles/\(dark ? "dark" : "positron")")!
        if let (data, answer) = try? await URLSession.shared.data(from: url), (answer as? HTTPURLResponse)?.statusCode == 200, let ready = prepare(data, dark: dark) {
            try? ready.write(to: kept(dark), atomically: true, encoding: .utf8)
            return ready
        }
        return try? String(contentsOf: kept(dark), encoding: .utf8)
    }

    /// OpenFreeMap's dark style is nearly black on black. These colours make its streets, water and railways visible.
    private static let darkColors = [
        "background": "#122324", "water": "#0c3a47", "waterway": "#0c3a47", "building": "#1a2f30",
        "landcover_wood": "#17362c", "landuse_park": "#17362c", "landuse_residential": "#122324",
        "aeroway-area": "#1a2f30", "aeroway-runway": "#2b4445", "aeroway-taxiway": "#2b4445", "road_area_pier": "#122324", "road_pier": "#122324",
        "highway_path": "#294142", "highway_minor": "#2f4a4b", "highway_major_inner": "#3a5859", "highway_major_subtle": "#3a5859", "highway_major_casing": "#1a2f30",
        "highway_motorway_inner": "#4a6b6c", "highway_motorway_subtle": "#4a6b6c", "highway_motorway_casing": "#1a2f30",
        "railway": "#5d7f7f", "railway_minor": "#5d7f7f", "railway_transit": "#5d7f7f",
    ]
    /// The many layers of the light map are told apart by what they draw.
    private static func lightColor(_ id: String, _ type: String, _ what: String?) -> String? {
        switch (type, what) {
        case ("background", _): "#eaf2f1"
        case ("fill", "water"), ("line", "waterway"): "#bbdde0"
        case ("fill", "park"), ("fill", "landcover"): "#d3e8dc"
        case ("fill", "building"): "#dfeae9"
        case ("fill", _): "#eaf2f1"
        case ("line", "transportation"): id.contains("rail") ? "#9db8b5" : id.contains("casing") ? "#cfe0de" : "#fff"
        default: nil
        }
    }
    static func prepare(_ data: Data, dark: Bool) -> String? {
        guard var style = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let layers = style["layers"] as? [[String: Any]] else { return nil }
        style["layers"] = layers.map { original -> [String: Any] in
            var l = original, paint = l["paint"] as? [String: Any] ?? [:]
            guard let id = l["id"] as? String, let type = l["type"] as? String else { return l }
            if let color = dark ? darkColors[id] : lightColor(id, type, l["source-layer"] as? String) { paint["\(type)-color"] = color }
            if type == "symbol" {
                paint["text-color"] = dark ? "#d3e2e0" : "#3d5a58"; paint["text-halo-color"] = dark ? "#0c1a1b" : "#f4f8f7"; paint["text-halo-width"] = 1.5
                if var layout = l["layout"] as? [String: Any], let field = layout["text-field"], "\(field)".contains("name") {
                    layout["text-field"] = ["coalesce", ["get", "name:he"], ["get", "name"]] as [Any]; l["layout"] = layout
                }
            }
            if !paint.isEmpty { l["paint"] = paint }
            return l
        }
        return (try? JSONSerialization.data(withJSONObject: style)).flatMap { String(data: $0, encoding: .utf8) }
    }
}
