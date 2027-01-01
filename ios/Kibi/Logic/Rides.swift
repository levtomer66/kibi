import Foundation

// The rider's own list of rides. It stays on the phone: nothing here is ever sent anywhere.

nonisolated struct Ride: Codable, Hashable, Identifiable, Sendable {
    struct Line: Codable, Hashable, Sendable { var mode: String; var line: String }
    var id: String; var start: Date; var from: String; var to: String; var lines: [Line]
    /// The estimate at the time of saving, so a later price update does not change the past. Nil when it was not known.
    var price: Double?
}
nonisolated struct Month: Identifiable { var id: String; var rides: [Ride]; var total: Double; var unpriced: Int }

/// The month in Israel, as 2026-12.
nonisolated func monthOf(_ d: Date) -> String { String(Israel.day(d).prefix(7)) }

nonisolated extension Trip {
    /// Nil for a trip that is all on foot. Only the names of stops are kept, not the rider's address.
    var logged: Ride? {
        guard let a = rides.first, let b = rides.last else { return nil }
        let id = ([a.start.ISO8601Format(), a.from.name, b.to.name] + rides.map { "\($0.mode) \($0.line)" }).joined(separator: "|")
        return Ride(id: id, start: a.start, from: a.from.name, to: b.to.name, lines: rides.map { .init(mode: $0.mode, line: $0.line) }, price: estimateFare(legs)?.total)
    }
}
/// Newest month first, and newest ride first in it.
nonisolated func byMonth(_ rides: [Ride]) -> [Month] {
    Dictionary(grouping: rides) { monthOf($0.start) }.sorted { $0.key > $1.key }.map { key, list in
        Month(id: key, rides: list.sorted { $0.start > $1.start }, total: list.reduce(0) { $0 + ($1.price ?? 0) * 100 }.rounded() / 100, unpriced: list.count { $0.price == nil })
    }
}
/// A table for Excel or Google Sheets.
nonisolated func toCsv(_ rides: [Ride]) -> String {
    // A cell that begins with one of these could run as a formula.
    func cell(_ v: String) -> String { "\"" + ((v.first.map { "=+-@\t\r".contains($0) } ?? false) ? "'" + v : v).replacing("\"", with: "\"\"") + "\"" }
    let rows = rides.sorted { $0.start < $1.start }.map { r in
        let lines = r.lines.map { "\(kind($0.mode).name) \($0.line)".trimmingCharacters(in: .whitespaces) }.joined(separator: ", ")
        let price = r.price.map { $0 == $0.rounded() ? "\(Int($0))" : "\($0)" } ?? ""
        return [Israel.day(r.start), clock(r.start), r.from, r.to, lines].map(cell).joined(separator: ",") + "," + price
    }
    // The mark at the start tells Excel that the file is UTF-8. Without it the Hebrew is unreadable.
    return "\u{feff}" + ([["תאריך", "שעה", "מ", "אל", "קווים", "מחיר משוער בשקלים"].map(cell).joined(separator: ",")] + rows).joined(separator: "\r\n") + "\r\n"
}
