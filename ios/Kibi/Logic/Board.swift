import Foundation

/// Puts the estimates into the list of a stop, in order of time. A late bus is no longer in the list, because its
/// planned time is over, so it is added. What the source calls real time or cancelled is never replaced.
nonisolated func withEstimates(_ board: [Departure], _ estimates: [Departure]) -> [Departure] {
    func same(_ d: Departure) -> String { "\(d.tripId ?? "")|\(d.scheduled.timeIntervalSince1970)" }
    var known = Dictionary(estimates.map { (same($0), $0) }, uniquingKeysWith: { $1 })
    var list = board.map { d in
        let e = known.removeValue(forKey: same(d))
        guard let e, d.tripId != nil, !d.realTime, !d.cancelled else { return d }
        var new = d; new.time = e.time; new.estimate = e.estimate
        return new
    }
    for e in estimates where known.removeValue(forKey: same(e)) != nil && e.estimate != nil && !e.passed { list.append(e) }
    return list.enumerated().sorted { ($0.element.time, $0.offset) < ($1.element.time, $1.offset) }.map(\.element)
}
nonisolated extension [Departure] {
    /// What has not left more than a minute ago.
    func coming(_ now: Date) -> [Departure] { filter { minutesUntil($0.time, now) >= -1 } }
}
