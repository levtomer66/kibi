import Foundation

/// The server of the web app. It holds the caching, the credits and the estimates, so the phone never calls the data services itself.
enum API {
    /// The address is in Info.plist. Tests point it at this computer.
    static let base: URL = {
        #if DEBUG
        if let test = ProcessInfo.processInfo.environment["KIBI_API"], let url = URL(string: test) { return url }
        #endif
        return URL(string: Bundle.main.object(forInfoDictionaryKey: "KibiAPI") as? String ?? "")!
    }()
    /// Links that are sent to other people.
    nonisolated static let home = URL(string: "https://kibi.hatom.im")!

    private static let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.requestCachePolicy = .reloadIgnoringLocalCacheData   // old times mislead
        c.timeoutIntervalForRequest = 50
        c.httpAdditionalHeaders = ["User-Agent": "Kibi-iOS/1.0", "Accept": "application/json"]
        return URLSession(configuration: c)
    }()
    static let decoder: JSONDecoder = {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .custom { decoder in
            let c = try decoder.singleValueContainer(), s = try c.decode(String.self)
            guard let date = parseDate(s) else { throw DecodingError.dataCorruptedError(in: c, debugDescription: "not a date: \(s)") }
            return date
        }
        return d
    }()

    static func get<T: Decodable>(_ path: String, _ params: [String: String]) async throws -> T {
        var url = URLComponents(url: base.appending(path: "api/\(path)"), resolvingAgainstBaseURL: false)!
        url.queryItems = params.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
        url.percentEncodedQuery = url.percentEncodedQuery?.replacing("+", with: "%2B")
        let (data, answer) = try await session.data(from: url.url!)
        guard (answer as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
        return try decoder.decode(T.self, from: data)
    }
    static func stops(_ b: Box) async throws -> [Stop] { try await get("stops", b.params) }
    static func vehicles(_ b: Box) async throws -> [Vehicle] { try await get("vehicles", b.params) }
    static func vehicles(line: String) async throws -> [Vehicle] { try await get("vehicles", ["line": line]) }
    static func departures(_ stop: String) async throws -> [Departure] { try await get("departures", ["stop": stop]) }
    static func estimates(_ stop: String) async throws -> [Departure] { try await get("estimates", ["stop": stop]) }
    static func plan(_ params: [String: String]) async throws -> TripPage { try await get("plan", params) }
    static func geocode(_ text: String, near: Point) async throws -> [Place] {
        try await get("geocode", ["q": text, "lat": String(format: "%.1f", near.lat), "lon": String(format: "%.1f", near.lon)])
    }
}
