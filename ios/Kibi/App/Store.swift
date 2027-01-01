import Foundation

/// What the rider saved. It is kept on this phone only.
enum Store {
    private static let folder: URL = {
        let f = URL.applicationSupportDirectory.appending(path: "kibi")
        #if DEBUG
        // UI tests start from a known state.
        let env = ProcessInfo.processInfo.environment
        if env["KIBI_RESET"] != nil { try? FileManager.default.removeItem(at: f); UserDefaults.standard.removeObject(forKey: "kibi:theme") }
        try? FileManager.default.createDirectory(at: f, withIntermediateDirectories: true)
        if let s = env["KIBI_SAVED"] { try? Data(s.utf8).write(to: f.appending(path: "saved.json")) }
        if let s = env["KIBI_RIDES"] { try? Data(s.utf8).write(to: f.appending(path: "rides.json")) }
        #endif
        try? FileManager.default.createDirectory(at: f, withIntermediateDirectories: true)
        return f
    }()
    static func read<T: Decodable>(_ name: String, _ type: T.Type) -> T? {
        guard let data = try? Data(contentsOf: folder.appending(path: name + ".json")) else { return nil }
        return try? API.decoder.decode(type, from: data)
    }
    /// Says whether it could be saved.
    @discardableResult static func write(_ value: some Encodable, _ name: String) -> Bool {
        let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601
        do { try e.encode(value).write(to: folder.appending(path: name + ".json"), options: .atomic); return true } catch { return false }
    }
    static func remove(_ name: String) { try? FileManager.default.removeItem(at: folder.appending(path: name + ".json")) }

    /// A ride that cannot be read is left out, and the others stay.
    nonisolated struct Lenient<T: Decodable>: Decodable { let value: T?; init(from d: Decoder) { value = try? T(from: d) } }
    static func rides() -> [Ride] { (read("rides", [Lenient<Ride>].self) ?? []).compactMap(\.value) }
}
