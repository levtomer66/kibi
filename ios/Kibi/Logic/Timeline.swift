import Foundation

// Places things on a time scale.

/// Minutes on the ruler of a stop. The server loads departures for at least this long.
nonisolated let rulerMinutes = 30

/// Puts badges on as few rows as possible, so that none cover each other. `at` rises. Nil means that there was no room.
nonisolated func inRows(_ items: [(at: Double, width: Double)], most: Int) -> [Int?] {
    var free: [Double] = []   // where each row is free again
    return items.map { at, width in
        for r in 0..<most {
            if r < free.count { if at - width / 2 < free[r] { continue }; free[r] = at + width / 2 } else { free.append(at + width / 2) }
            return r
        }
        return nil
    }
}

nonisolated struct Axis: Equatable {
    var from: Date, to: Date, ticks: [Date]
    /// One scale for all trips, with at most `most` round times on it.
    init?(_ trips: [(start: Date, end: Date)], most: Int = 4) {
        guard let from = trips.map(\.start).min(), let to = trips.map(\.end).max(), to > from else { return nil }
        self.from = from; self.to = to; ticks = []
        for step in [5.0, 10, 15, 20, 30, 60, 120, 180, 360, 720, 1440].map({ $0 * 60 }) {
            var t = (from.timeIntervalSince1970 / step).rounded(.up) * step, all: [Date] = []
            while t <= to.timeIntervalSince1970, all.count <= most { all.append(Date(timeIntervalSince1970: t)); t += step }
            if all.count <= most { ticks = all; return }
        }
    }
    /// Place on the scale from 0 to 1, never outside it.
    func place(_ t: Date) -> Double { min(1, max(0, t.timeIntervalSince(from) / to.timeIntervalSince(from))) }
}

/// Space before a departure, in units of 16 points. It grows with the wait, but a long night does not push everything off the screen.
nonisolated func spaceFor(_ wait: Int) -> Double { (min(4, max(0, Double(wait - 3) * 0.24)) * 100).rounded() / 100 }
