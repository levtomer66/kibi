import XCTest
@testable import Kibi

// The cases of tests/unit/fares.test.ts, with the official examples of docs/fares.md.
@MainActor final class FaresTests: XCTestCase {
    private static let places: [String: (Double, Double)] = [
        "tlvSavidor": (32.082916, 34.795635),
        "tlvLevinsky": (32.05693, 34.779057),
        "tlvHagana": (32.054783, 34.78392),
        "tlvCenterRail": (32.083714, 34.79825),
        "tlvHaganaRail": (32.053978, 34.78484),
        "tlvAllenby": (32.062790, 34.775130),
        "malha": (31.752743, 35.186905),
        "jlmCentral": (31.788654, 35.203667),
        "pisgatZeev": (31.823881, 35.237534),
        "jlmRail": (31.788061, 35.202545),
        "givatMordechai": (31.767092, 35.193226),
        "rehovot": (31.893398, 34.808193),
        "rishon": (31.96639, 34.784035),
        "yavne": (31.890228, 34.731686),
        "yavneWestRail": (31.891676, 34.731525),
        "ashdod": (31.790236, 34.639343),
        "ashdodRail": (31.77406, 34.666058),
        "ashdodRailBus": (31.77472, 34.66614),
        "petahTikva": (32.094692, 34.88654),
        "batYam": (32.00229, 34.74682),
        "kastina": (31.726871, 34.75497),
        "beitKama": (31.441212, 34.763313),
        "beerSheva": (31.241665, 34.79648),
        "beerShevaRail": (31.242886, 34.798546),
        "eilat": (29.557507, 34.95336),
        "eilatNegev": (29.55774, 34.953606),
        "yotvata": (29.893787, 35.06324),
        "ramon": (29.712933, 35.00105),
        "hofHacarmelRail": (32.7936, 34.957405),
        "hofHacarmel": (32.793064, 34.957645),
        "lebHamifratz": (32.79335, 35.039017),
        "hutzotHamifratz": (32.806297, 35.05706),
        "acreRail": (32.928337, 35.082985),
        "acre": (32.9282, 35.082695),
    ]
    private let t0 = parseDate("2026-12-31T08:00:00Z")!
    private func ride(_ from: LegStop, _ to: LegStop, _ min: Double = 0, _ mode: String = "BUS") -> Leg {
        Leg(mode: mode, line: "", headsign: "", agency: "", start: t0.addingTimeInterval(min * 60), end: t0.addingTimeInterval((min + 15) * 60), minutes: 15, realTime: false, cancelled: false, from: from, to: to, stops: 1, path: [])
    }
    private func at(_ n: String) -> LegStop { let p = Self.places[n]!; return LegStop(name: n, lat: p.0, lon: p.1) }
    private func ride(_ a: String, _ b: String, _ min: Double = 0, _ mode: String = "BUS") -> Leg { ride(at(a), at(b), min, mode) }
    private func train(_ a: String, _ b: String, _ min: Double = 0) -> Leg { ride(a, b, min, "REGIONAL_RAIL") }
    /// A ride of `km` to the north. One degree of latitude is 111.195 km on this globe.
    private func along(_ km: Double, _ min: Double = 0, _ mode: String = "BUS") -> Leg { let a = at("tlvSavidor"); return ride(a, LegStop(name: "", lat: a.lat + km / 111.19508, lon: a.lon), min, mode) }
    private func prices(_ l: Leg...) -> [Double]? { estimateFare(l)?.rides.map(\.price) }

    func testOfficialExamples() {
        let all: [(Int, String, [Leg], Double, Double?)] = [
            (1, "Savidor to Levinsky, bus 60", [ride("tlvSavidor", "tlvLevinsky")], 8, nil),
            (2, "Malha to Pisgat Ze'ev, 31, 541, L1 *", [ride("malha", "givatMordechai"), ride("givatMordechai", "jlmCentral", 20), ride("jlmCentral", "pisgatZeev", 45, "TRAM")], 8, nil),
            (3, "Rehovot to Rishon LeZion, 164", [ride("rehovot", "rishon")], 8, nil),
            (4, "Yavne to Ashdod, 45", [ride("yavne", "ashdod")], 8, nil),
            (5, "Yavne to Ashdod, train and bus 1", [train("yavneWestRail", "ashdodRail"), ride("ashdodRailBus", "ashdod", 25)], 19.5, nil),
            (6, "Petah Tikva to Bat Yam, R1", [ride("petahTikva", "batYam", 0, "TRAM")], 14.5, nil),
            (7, "Petah Tikva to Bat Yam, R1 and 83 *", [ride("petahTikva", "tlvAllenby", 0, "TRAM"), ride("tlvAllenby", "batYam", 45)], 8, nil),
            (8, "Ashdod to Tel Aviv, 281", [ride("ashdod", "tlvLevinsky")], 14.5, nil),
            (9, "Ashdod to Tel Aviv, 320 and 50 *", [ride("ashdod", "tlvLevinsky"), ride("tlvLevinsky", "tlvSavidor", 60)], 22.5, nil),
            (10, "Ashdod to Tel Aviv, 29 and train", [ride("ashdod", "ashdodRailBus"), train("ashdodRail", "tlvHaganaRail", 25)], 29, nil),
            (11, "Tel Aviv to Jerusalem, train", [train("tlvCenterRail", "jlmRail")], 27, nil),
            (12, "Tel Aviv to Jerusalem, 490 and 615 *", [ride("tlvSavidor", "givatMordechai"), ride("givatMordechai", "jlmCentral", 50)], 27, nil),
            (13, "Tel Aviv to Be'er Sheva, 370", [ride("tlvSavidor", "beerSheva")], 19, nil),
            (14, "Tel Aviv to Be'er Sheva, train", [train("tlvCenterRail", "beerShevaRail")], 30.5, nil),
            (15, "Tel Aviv to Be'er Sheva, 300, 594, 343 *", [ride("tlvLevinsky", "kastina"), ride("kastina", "beitKama", 60), ride("beitKama", "beerSheva", 110)], 43.5, 29),
            (16, "Tel Aviv to Eilat, 390", [ride("tlvSavidor", "eilat")], 74, nil),
            (17, "Tel Aviv to Eilat, 370 and 397", [ride("tlvSavidor", "beerSheva"), ride("beerSheva", "eilat", 100)], 44.84, nil),
            (18, "Hof HaCarmel to Acre, train", [train("hofHacarmelRail", "acreRail")], 21, nil),
            (19, "Hof HaCarmel to Acre, 49, 4, 272 *", [ride("hofHacarmel", "hutzotHamifratz"), ride("hutzotHamifratz", "lebHamifratz", 35), ride("lebHamifratz", "acre", 50)], 22.5, nil),
        ]
        XCTAssertEqual(all.count, 19)
        for (n, name, legs, total, day) in all { let f = estimateFare(legs); XCTAssertEqual(f?.total, total, "\(n) \(name)"); XCTAssertEqual(f?.cheaperDay, day, "\(n) \(name)") }
    }
    func testBands() {
        XCTAssertEqual(prices(along(14.99)), [8]); XCTAssertEqual(prices(along(15.01)), [14.5]); XCTAssertEqual(prices(along(39.99)), [14.5]); XCTAssertEqual(prices(along(40.01)), [19])
        XCTAssertEqual([15, 15.001, 40, 75.001, 120, 225].map { Prices.band($0).train }, [11.5, 21, 21, 30.5, 30.5, 52.5]); XCTAssertNil(Prices.band(225.001).train)
    }
    func testFreeTransfers() {
        XCTAssertEqual(prices(along(5), along(5, 89)), [8, 0]); XCTAssertEqual(prices(along(5), along(5, 90)), [8, 8])
        XCTAssertEqual(prices(along(5), along(5, 60), along(5, 100)), [8, 0, 8]); XCTAssertEqual(prices(along(5), along(5, 95), along(5, 180)), [8, 8, 0])
        XCTAssertEqual(prices(along(5), along(5, 20, "TRAM"), along(5, 40, "FUNICULAR")), [8, 0, 0])
        XCTAssertEqual(prices(along(20), along(5, 30)), [14.5, 8]); XCTAssertEqual(prices(along(5), along(20, 20), along(5, 60)), [8, 14.5, 0])
        XCTAssertEqual(prices(along(5), along(5, 20, "REGIONAL_RAIL"), along(5, 50)), [8, 11.5, 8])
    }
    func testAChangeOfTrainsIsOneRide() {
        XCTAssertEqual(prices(train("jlmRail", "tlvHaganaRail"), ride("tlvHaganaRail", "tlvHaganaRail", 60, "WALK"), train("tlvHaganaRail", "beerShevaRail", 70)), [27])
        XCTAssertEqual(prices(train("jlmRail", "tlvHaganaRail"), ride("tlvHagana", "tlvSavidor", 45), train("tlvCenterRail", "beerShevaRail", 80)), [27, 8, 30.5])
    }
    func testEilat() {
        XCTAssertEqual(prices(ride("eilat", "eilatNegev")), [6.77]); XCTAssertEqual(prices(ride("yotvata", "eilat")), [12.28])
        XCTAssertNil(prices(ride("ramon", "yotvata"))); XCTAssertNil(prices(ride("beerSheva", "yotvata")))
    }
    func testNoPriceInsteadOfAGuess() {
        XCTAssertNil(estimateFare([])); XCTAssertNil(prices(along(1, 0, "WALK"))); XCTAssertNil(prices(along(226, 0, "REGIONAL_RAIL")))
        var off = along(5, 20); off.cancelled = true
        XCTAssertNil(prices(along(5), off))
        for m in ["OTHER", "ODM", "RIDE_SHARING", "FERRY", "AIRPLANE", "CAR", ""] { XCTAssertNil(prices(along(5), along(5, 20, m)), m) }
    }
    func testThePlannedPriceUpdate() {
        func on(_ s: String) -> Fare? { var l = along(5); l.start = parseDate(s)!; return estimateFare([l]) }
        XCTAssertEqual(on("2027-01-24T21:59:00Z")?.mayHaveChanged, false); XCTAssertEqual(on("2027-01-24T22:00:00Z")?.mayHaveChanged, true); XCTAssertNil(on("2025-04-24T09:00:00Z"))
        XCTAssertEqual(Prices.text(Prices.mayChangeOn), "25.1.2027")
    }
    func testADayPass() {
        let three = [along(20), along(20, 60), along(20, 120)], night = three.map { l in var n = l; n.start = l.start.addingTimeInterval(-7.5 * 3600); return n }
        XCTAssertEqual(estimateFare(three)?.cheaperDay, 29); XCTAssertNil(estimateFare(Array(three.prefix(2)))?.cheaperDay)
        XCTAssertEqual(estimateFare(night)?.total, 43.5); XCTAssertNil(estimateFare(night)?.cheaperDay)
    }
}
