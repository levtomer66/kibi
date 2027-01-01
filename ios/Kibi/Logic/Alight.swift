import Foundation

// "Get off soon": follows the rider's position along a planned trip. Pure, so that rides can be simulated in tests.

nonisolated struct Fix: Located { var lat: Double, lon: Double, accuracy: Double; var speed: Double? = nil }
/// `leg` counts rides only, without the walks. `metres` is the distance to the stop to get off at.
nonisolated struct Watch: Equatable { var leg: Int; var near = false; var metres: Int? = nil; var over = false }

/// How far before the stop to warn: enough time to stand up, but never most of a short ride.
nonisolated func warnAt(_ ride: Leg, _ speed: Double? = nil) -> Double {
    min(max(kind(ride.mode) == .rail ? 3000 : 500, (speed ?? 0) * 100), metres(ride.from, ride.to) * 0.4)
}
/// Metres from a point to the drawn route of a ride.
nonisolated func offRoute(_ ride: Leg, _ p: Located) -> Double {
    let k = 111320.0, c = cos(p.lat * .pi / 180)
    let line = ride.path.count > 1 ? ride.path : [[ride.from.lon, ride.from.lat], [ride.to.lon, ride.to.lat]]
    let pts = line.map { (x: ($0[0] - p.lon) * k * c, y: ($0[1] - p.lat) * k) }
    return zip(pts, pts.dropFirst()).map { a, b in
        let dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy
        let t = len > 0 ? min(1, max(0, -(a.x * dx + a.y * dy) / len)) : 0
        return hypot(a.x + t * dx, a.y + t * dy)
    }.min() ?? .infinity
}
nonisolated extension Trip {
    /// The alert makes sense only around the time of the trip.
    func isNow(_ now: Date) -> Bool { now > start.addingTimeInterval(-30 * 60) && now < end.addingTimeInterval(60 * 60) }
}
private nonisolated func usable(_ ride: Leg, _ fix: Fix) -> Bool { fix.accuracy >= 0 && fix.accuracy <= max(200, warnAt(ride) / 2) }

nonisolated extension Watch {
    /// Nil while the position is too rough to say anything.
    static func begin(_ rides: [Leg], _ fix: Fix) -> Watch? {
        guard let first = rides.first, usable(first, fix) else { return nil }
        // Someone may turn it on in the second bus. At a transfer both rides are close: the earlier one wins only if its stop is still ahead.
        let far = rides.map { offRoute($0, fix) }, closest = far.min()!
        let leg = rides.indices.first { far[$0] <= closest + 100 && ($0 == rides.count - 1 || kibiMetres(rides[$0].to, fix) > 150) }
        return Watch(leg: leg ?? 0).follow(rides, fix)
    }
    /// The next state after a new position. `near` turns on once per ride and stays on until the rider has left the stop.
    func follow(_ rides: [Leg], _ fix: Fix) -> Watch {
        guard !over, rides.indices.contains(leg), usable(rides[leg], fix) else { return self }
        let left = kibiMetres(fix, rides[leg].to), limit = warnAt(rides[leg], fix.speed)
        if near && left > max(limit, 500) * 1.5 { return next(rides) }
        var w = self; w.metres = rounded(left); w.near = near || left <= limit
        return w
    }
    /// The rider got off, or has clearly left the stop.
    func next(_ rides: [Leg]) -> Watch {
        if leg + 1 < rides.count { return Watch(leg: leg + 1) }
        var w = self; w.near = false; w.over = true
        return w
    }
}
/// `Watch.metres` hides the function of the same name.
private nonisolated func kibiMetres(_ a: Located, _ b: Located) -> Double { metres(a, b) }
