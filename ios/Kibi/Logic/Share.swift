import Foundation

nonisolated struct SharedTrip: Equatable {
    var from: Place, to: Place, at: Date

    /// Opens in the web app, so the other person needs no app. The places go after the "#": browsers do not send that part to any server.
    var link: URL {
        func point(_ p: Place) -> String { String(format: "%.5f,%.5f", p.lat, p.lon) }
        var q = URLComponents(); q.queryItems = [("from", point(from)), ("fromName", from.name), ("to", point(to)), ("toName", to.name), ("at", at.formatted(Date.ISO8601FormatStyle(includingFractionalSeconds: true)))]
            .map { URLQueryItem(name: $0, value: $1) }
        var url = URLComponents(url: API.home, resolvingAgainstBaseURL: false)!
        url.path = "/"
        // "+" means a space to the web app, and "#" may not appear twice.
        url.percentEncodedFragment = q.percentEncodedQuery?.replacing("+", with: "%2B")
        return url.url!
    }
    init(from: Place, to: Place, at: Date) { self.from = from; self.to = to; self.at = at }

    /// Reads the part of a link after the "#". Anyone can write such a link, so everything in it is checked.
    init?(_ url: URL) {
        guard let hash = URLComponents(url: url, resolvingAgainstBaseURL: false)?.percentEncodedFragment else { return nil }
        var q = URLComponents(); q.percentEncodedQuery = hash.replacing("+", with: "%20")
        let all = Dictionary((q.queryItems ?? []).map { ($0.name, $0.value ?? "") }, uniquingKeysWith: { a, _ in a })
        func place(_ key: String) -> Place? {
            guard let m = (all[key] ?? "").wholeMatch(of: /(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/), let lat = Double(m.1), let lon = Double(m.2), inIsrael(lat, lon) else { return nil }
            let name = String((all[key + "Name"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).prefix(80))
            return name.isEmpty ? nil : Place(name: name, lat: lat, lon: lon)
        }
        guard let from = place("from"), let to = place("to"), let at = parseDate(all["at"] ?? "") else { return nil }
        self.init(from: from, to: to, at: at)
    }
}
