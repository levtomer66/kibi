import Foundation

nonisolated enum Order: String, CaseIterable {
    case time, fast, changes, walk
    var name: String { switch self { case .time: "שעה"; case .fast: "מהיר"; case .changes: "החלפות"; case .walk: "הליכה" } }
}
nonisolated extension Trip {
    var walkMinutes: Int { legs.reduce(0) { $0 + ($1.isWalk ? $1.minutes : 0) } }
    var changes: String { rides.isEmpty ? "כל הדרך ברגל" : transfers == 0 ? "בלי החלפות" : transfers == 1 ? "החלפה אחת" : "\(transfers) החלפות" }
}
/// Trips that are equal by the chosen rule stay in order of time.
nonisolated func sortTrips(_ trips: [Trip], _ order: Order) -> [Trip] {
    func rule(_ t: Trip) -> [Double] {
        let time = [t.start.timeIntervalSince1970, t.end.timeIntervalSince1970], m = Double(t.minutes)
        switch order {
        case .time: return time
        case .fast: return [m] + time
        case .changes: return [Double(t.transfers), m] + time
        case .walk: return [Double(t.walkMinutes), m] + time
        }
    }
    return trips.map { (rule($0), $0) }.sorted { $0.0.lexicographicallyPrecedes($1.0) }.map(\.1)
}
/// Adds a page of earlier or later trips, without repeating any.
nonisolated func mergeTrips(_ old: [Trip], _ more: [Trip]) -> [Trip] {
    let known = Set(old.map(\.id))
    return old + more.filter { !known.contains($0.id) }
}
