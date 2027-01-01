import Foundation

nonisolated func inIsrael(_ lat: Double, _ lon: Double) -> Bool { lat > 29.3 && lat < 33.6 && lon > 34 && lon < 36 }

/// Distance in metres. Precise enough inside one city.
nonisolated func metres(_ a: Located, _ b: Located) -> Double {
    let y = (b.lat - a.lat) * 111320, x = (b.lon - a.lon) * 111320 * cos(a.lat * .pi / 180)
    return hypot(x, y)
}
/// Straight line over the globe, for fares. `metres` is meant for one city only.
nonisolated func kilometres(_ a: Located, _ b: Located) -> Double {
    let r = Double.pi / 180
    let h = pow(sin((b.lat - a.lat) * r / 2), 2) + cos(a.lat * r) * cos(b.lat * r) * pow(sin((b.lon - a.lon) * r / 2), 2)
    return 2 * 6371.0088 * asin(sqrt(h))
}

/// A map area.
nonisolated struct Box: Equatable, Sendable {
    var south: Double, west: Double, north: Double, east: Double
    /// Rounded outwards, so that small moves of the map do not cause a new request and neighbours share an answer.
    var rounded: Box {
        func down(_ x: Double) -> Double { floor(x * 100) / 100 }
        func up(_ x: Double) -> Double { ceil(x * 100) / 100 }
        return Box(south: down(south), west: down(west), north: up(north), east: up(east))
    }
    var params: [String: String] { ["south": south, "west": west, "north": north, "east": east].mapValues { String(format: "%.2f", $0) } }
}
