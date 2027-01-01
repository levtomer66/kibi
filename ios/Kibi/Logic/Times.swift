import Foundation

// Every time on the screen is the time in Israel, and says whether it is real time, an estimate or the timetable.

nonisolated enum Israel {
    static let zone = TimeZone(identifier: "Asia/Jerusalem")!
    static let calendar: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = zone; c.locale = Locale(identifier: "he_IL"); return c }()
    static func text(_ d: Date, _ format: String, _ locale: String = "he_IL") -> String {
        let f = DateFormatter()
        f.calendar = calendar; f.timeZone = zone; f.locale = Locale(identifier: locale); f.dateFormat = format
        return f.string(from: d)
    }
    /// The day, as 2026-12-31.
    static func day(_ d: Date) -> String { text(d, "yyyy-MM-dd", "en_US_POSIX") }
}

/// Dates with and without parts of a second, ending in Z or in an offset.
nonisolated func parseDate(_ s: String) -> Date? {
    if let d = try? Date(s, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true)) { return d }
    if let d = try? Date(s, strategy: .iso8601) { return d }
    // More digits than the parser takes.
    return try? Date(s.replacing(/\.\d+/, with: ""), strategy: .iso8601)
}

/// Half goes up, as in the web app.
nonisolated func rounded(_ x: Double) -> Int { Int((x + 0.5).rounded(.down)) }

/// Without a formatter, because lists ask for many of these.
nonisolated func clock(_ d: Date) -> String {
    let c = Israel.calendar.dateComponents([.hour, .minute], from: d)
    return String(format: "%02d:%02d", c.hour ?? 0, c.minute ?? 0)
}
nonisolated func minutesUntil(_ d: Date, _ now: Date) -> Int { rounded(d.timeIntervalSince(now) / 60) }
nonisolated func duration(_ m: Int) -> String { m < 60 ? "\(m) דק׳" : "\(m / 60):\(String(format: "%02d", m % 60)) שע׳" }
nonisolated func ago(_ d: Date, _ now: Date) -> String {
    let s = max(0, rounded(now.timeIntervalSince(d)))
    return s < 90 ? "לפני \(s) שניות" : "לפני \(rounded(Double(s) / 60)) דקות"
}
nonisolated func shekels(_ n: Double) -> String { (n == n.rounded() ? "\(Int(n))" : String(format: "%.2f", n)) + "\u{a0}₪" }

/// Typical age in minutes of the positions on the map. They arrive late, so the app has to say so.
nonisolated func typicalAge(_ times: [Date], _ now: Date) -> Int? {
    let ages = times.map { now.timeIntervalSince($0) / 60 }.sorted()
    return ages.isEmpty ? nil : max(0, rounded(ages[ages.count / 2]))
}

/// A range like "9 to 64 minutes" says no more than "over 9".
private nonisolated func tooWide(_ from: Int, _ to: Int) -> Bool { to >= 60 || to - from > 20 }

nonisolated extension Departure {
    /// Real time, or only planned.
    var source: String { passed ? "כנראה כבר עבר" : estimate != nil ? "הערכה, בלוח \(clock(scheduled))" : realTime ? "זמן אמת" : "לפי הלוח" }

    private func lastMinute(_ now: Date, _ m: Int) -> Int {
        if case let .range(_, latest) = estimate { return minutesUntil(latest, now) }
        return m
    }
    /// Minutes to wait in words. An estimate is a range, because one number would promise too much.
    func wait(_ now: Date) -> String {
        let m = minutesUntil(time, now), last = lastMinute(now, m)
        if last <= max(1, m) { return m <= 0 ? "עכשיו" : (estimate != nil ? "כ־" : "") + duration(m) }
        if m <= 0 { return tooWide(0, last) ? "בקרוב" : "עד \(duration(last))" }
        return tooWide(m, last) ? "מעל \(duration(m))" : "\(m)–\(last) דק׳"
    }
    /// The same for a small square: a number or a range, and whether it counts minutes.
    func waitShort(_ now: Date) -> (text: String, minutes: Bool) {
        let m = max(0, minutesUntil(time, now)), last = lastMinute(now, m)
        if last <= max(1, m) { return m == 0 ? ("עכשיו", false) : m < 60 ? ("\(m)", true) : (clock(time), false) }
        return (tooWide(m, last) ? "\(m)+" : "\(m)–\(last)", true)
    }
}

/// "מחר" or the weekday for a time on another day. Not for the next hours of a night out. Before Shabbat the next bus is often a day away.
nonisolated func otherDay(_ t: Date, _ now: Date) -> String {
    if Israel.day(t) == Israel.day(now) || t.timeIntervalSince(now) < 3 * 3600 { return "" }
    let c = Israel.calendar
    return c.dateComponents([.day], from: c.startOfDay(for: now), to: c.startOfDay(for: t)).day == 1 ? "מחר" : Israel.text(t, "EEE")
}
