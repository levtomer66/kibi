import Foundation

// The answers of the server (app/api in this repository). The names are the same as in lib/types.ts.

nonisolated struct Point: Codable, Hashable, Sendable { var lat: Double; var lon: Double }
nonisolated protocol Located { var lat: Double { get }; var lon: Double { get } }
extension Point: Located {}

nonisolated struct Place: Codable, Hashable, Sendable, Located {
    var name: String; var detail: String? = nil; var lat: Double; var lon: Double; var stopId: String? = nil
}
nonisolated struct Stop: Codable, Hashable, Sendable, Identifiable, Located {
    var id: String; var name: String; var code: String? = nil; var lat: Double; var lon: Double
}

/// Our own estimate. `Departure.time` is then the earliest likely time and `latest` the end of the range.
nonisolated enum Estimate: Codable, Hashable, Sendable {
    case range(from: Date, latest: Date), passed
    private enum Key: CodingKey { case from, latest, passed }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Key.self)
        if try c.decodeIfPresent(Bool.self, forKey: .passed) == true { self = .passed; return }
        self = .range(from: try c.decode(Date.self, forKey: .from), latest: try c.decode(Date.self, forKey: .latest))
    }
    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: Key.self)
        switch self {
        case .passed: try c.encode(true, forKey: .passed)
        case let .range(from, latest): try c.encode(from, forKey: .from); try c.encode(latest, forKey: .latest)
        }
    }
}
nonisolated struct Departure: Codable, Hashable, Sendable, Identifiable {
    var id: String; var line: String; var headsign: String; var agency: String; var mode: String
    var time: Date; var scheduled: Date; var realTime: Bool; var cancelled: Bool
    var lineRef: String? = nil; var tripId: String? = nil; var estimate: Estimate? = nil
    var passed: Bool { estimate == .passed }
}
nonisolated struct Vehicle: Codable, Hashable, Sendable, Identifiable, Located {
    var id: String; var lat: Double; var lon: Double; var bearing: Double?; var lineRef: String; var mode: String
    var line: String; var destination: String; var agency: String; var recordedAt: Date
}
nonisolated struct LegStop: Codable, Hashable, Sendable, Located { var name: String; var lat: Double; var lon: Double; var code: String? = nil }
nonisolated struct Leg: Codable, Hashable, Sendable, Identifiable {
    var mode: String; var line: String; var headsign: String; var agency: String
    var start: Date; var end: Date; var minutes: Int; var meters: Double? = nil
    var realTime: Bool; var cancelled: Bool; var from: LegStop; var to: LegStop
    var stops: Int; var lineRef: String? = nil
    /// Pairs of longitude and latitude, in this order.
    var path: [[Double]]
    var id: String { "\(mode) \(line) \(start.timeIntervalSince1970)" }
    var isWalk: Bool { mode == "WALK" }
}
nonisolated struct Trip: Codable, Hashable, Sendable, Identifiable {
    var id: String; var start: Date; var end: Date; var minutes: Int; var transfers: Int; var legs: [Leg]
    /// Without the walks.
    var rides: [Leg] { legs.filter { !$0.isWalk } }
}
/// `earlier` and `later` ask for the trips before and after these.
nonisolated struct TripPage: Codable, Sendable { var trips: [Trip]; var earlier: String? = nil; var later: String? = nil }

/// A line that the rider follows at one saved stop.
nonisolated struct FavLine: Codable, Hashable, Sendable { var stopId: String; var line: String; var headsign: String; var mode: String }
nonisolated struct Saved: Codable, Equatable, Sendable {
    var home: Place? = nil, work: Place? = nil, stops: [Stop] = [], lines: [FavLine] = [], payApp: String? = nil
}

nonisolated extension Departure { var key: String { lineKey(mode, line, headsign) } }
nonisolated extension FavLine { var key: String { lineKey(mode, line, headsign) } }
/// Known by number and destination: one line can leave a stop for two places, and can have several route ids. Trains have no number.
nonisolated func lineKey(_ mode: String, _ line: String, _ headsign: String) -> String { "\(kind(mode).rawValue):\(line):\(headsign)" }

nonisolated enum Kind: String, Sendable {
    case walk, bus, rail, tram, other
    var name: String {
        switch self { case .walk: "הליכה"; case .bus: "אוטובוס"; case .rail: "רכבת"; case .tram: "רכבת קלה"; case .other: "קו" }
    }
}
nonisolated func kind(_ mode: String) -> Kind {
    switch mode {
    case "WALK": .walk
    case "BUS", "COACH": .bus
    case "TRAM", "SUBWAY": .tram
    default: ["RAIL", "SUBURBAN", "LONG_DISTANCE"].contains(where: mode.contains) ? .rail : .other
    }
}
