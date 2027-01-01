import XCTest
@testable import Kibi

// The same cases as tests/unit, for the logic that was ported from lib/.

private func date(_ s: String) -> Date { parseDate(s)! }
private func at(_ time: String) -> Date { date("2026-12-31T\(time):00Z") }
private func stop(_ name: String, _ lat: Double, _ lon: Double) -> LegStop { LegStop(name: name, lat: lat, lon: lon) }
private func leg(_ mode: String, _ a: LegStop, _ b: LegStop, _ start: Date = at("08:00"), minutes: Int = 20, line: String = "1") -> Leg {
    Leg(mode: mode, line: line, headsign: "", agency: "", start: start, end: start.addingTimeInterval(Double(minutes) * 60), minutes: minutes, realTime: false, cancelled: false, from: a, to: b, stops: 3, path: [[a.lon, a.lat], [b.lon, b.lat]])
}
private func trip(_ legs: [Leg], id: String = "t", transfers: Int = 0) -> Trip {
    Trip(id: id, start: legs[0].start, end: legs.last!.end, minutes: legs.reduce(0) { $0 + $1.minutes }, transfers: transfers, legs: legs)
}

@MainActor final class SameAsTheWebApp: XCTestCase {
    private func golden<T: Decodable>(_ name: String, _ type: T.Type) throws -> T {
        try API.decoder.decode(type, from: Data(contentsOf: XCTUnwrap(Bundle(for: Self.self).url(forResource: name, withExtension: "json"))))
    }
    struct FareAnswer: Decodable { struct R: Decodable { var train: Bool, km: Double, price: Double }; var total: Double, rides: [R], cheaperDay: Double?, mayHaveChanged: Bool }
    struct RideAnswer: Decodable { var start: Date, from: String, to: String, lines: [Ride.Line], price: Double? }
    struct PlanAnswer: Decodable { var page: TripPage, fares: [FareAnswer?], rides: [RideAnswer], sorted: [String: [String]] }

    func testRealTrips() throws {
        let g = try golden("plan", PlanAnswer.self)
        XCTAssertFalse(g.page.trips.isEmpty)
        for (i, t) in g.page.trips.enumerated() {
            let f = estimateFare(t.legs), e = g.fares[i]
            XCTAssertEqual(f?.total, e?.total); XCTAssertEqual(f?.cheaperDay, e?.cheaperDay); XCTAssertEqual(f?.mayHaveChanged, e?.mayHaveChanged)
            for (a, b) in zip(f?.rides ?? [], e?.rides ?? []) { XCTAssertEqual(a.price, b.price); XCTAssertEqual(a.km, b.km, accuracy: 0.001); XCTAssertEqual(a.train, b.train) }
            let r = try XCTUnwrap(t.logged), w = g.rides[i]
            XCTAssertEqual([r.from, r.to], [w.from, w.to]); XCTAssertEqual(r.start, w.start); XCTAssertEqual(r.lines, w.lines); XCTAssertEqual(r.price, w.price)
        }
        for o in Order.allCases { XCTAssertEqual(sortTrips(g.page.trips, o).map(\.id), g.sorted[o.rawValue]) }
    }
    struct Case: Decodable { var departure: Departure, wait: String, text: String, minutes: Bool, otherDay: String, source: String }
    struct TimesAnswer: Decodable { var now: Date, board: [Departure], estimates: [Departure], merged: [[String]], cases: [Case] }

    func testWordsForTimes() throws {
        let g = try golden("times", TimesAnswer.self)
        for c in g.cases {
            let d = c.departure, what = "\(d.time) \(String(describing: d.estimate))"
            XCTAssertEqual(d.wait(g.now), c.wait, what); XCTAssertEqual(d.source, c.source, what)
            XCTAssertEqual(d.waitShort(g.now).text, c.text, what); XCTAssertEqual(d.waitShort(g.now).minutes, c.minutes, what)
            XCTAssertEqual(otherDay(d.time, g.now), c.otherDay, what)
        }
        let merged = withEstimates(g.board, g.estimates)
        XCTAssertEqual(merged.map(\.tripId), g.merged.map { $0[0] }); XCTAssertEqual(merged.map(\.time), g.merged.map { date($0[1]) })
    }
}

@MainActor final class TimesTests: XCTestCase {
    func testDatesOfAllSources() {
        let t = Date(timeIntervalSince1970: 1_798_704_000)
        for s in ["2026-12-31T08:00:00Z", "2026-12-31T08:00:00.000Z", "2026-12-31T08:00:00+00:00", "2026-12-31T10:00:00+02:00", "2026-12-31T08:00:00.000000+00:00"] { XCTAssertEqual(parseDate(s), t, s) }
        XCTAssertNil(parseDate("soon"))
        XCTAssertEqual(clock(t), "10:00")
    }
    func testAges() {
        let now = at("10:00")
        XCTAssertNil(typicalAge([], now)); XCTAssertEqual(typicalAge([at("09:51"), at("09:52"), at("09:30")], now), 9); XCTAssertEqual(typicalAge([at("10:05")], now), 0)
        XCTAssertEqual(ago(at("09:59"), now), "לפני 60 שניות"); XCTAssertEqual(ago(at("09:52"), now), "לפני 8 דקות")
        XCTAssertEqual([shekels(8), shekels(37.5)], ["8\u{a0}₪", "37.50\u{a0}₪"]); XCTAssertEqual([duration(59), duration(71)], ["59 דק׳", "1:11 שע׳"])
    }
    func testAnotherLineOrDestinationIsAnotherKey() {
        XCTAssertNotEqual(lineKey("BUS", "5", "בת ים"), lineKey("BUS", "5", "חולון")); XCTAssertEqual(lineKey("BUS", "5", "א"), lineKey("COACH", "5", "א"))
    }
    func testWhatIsRealOrCancelledIsNotReplaced() {
        let d = Departure(id: "a", line: "5", headsign: "", agency: "", mode: "BUS", time: at("10:00"), scheduled: at("10:00"), realTime: true, cancelled: false, tripId: "t")
        var e = d; e.time = at("10:09"); e.estimate = .range(from: at("09:50"), latest: at("10:12"))
        var off = d; off.realTime = false; off.cancelled = true
        XCTAssertEqual(withEstimates([d], [e]), [d]); XCTAssertEqual(withEstimates([off], [e]), [off])
    }
}

@MainActor final class TimelineTests: XCTestCase {
    func testBadgesThatWouldCoverEachOtherGoToAnotherRow() {
        func w(_ m: Double...) -> [(at: Double, width: Double)] { m.map { ($0, 5) } }
        XCTAssertEqual(inRows(w(3, 9, 21), most: 3), [0, 0, 0]); XCTAssertEqual(inRows(w(3, 5, 6, 7, 12), most: 3), [0, 1, 2, nil, 0])
        XCTAssertEqual(inRows([(4, 5), (9, 5)], most: 1), [0, 0]); XCTAssertEqual(inRows([], most: 3), [])
    }
    func testTheScaleCoversAllTripsAndHasAFewRoundTimes() {
        let a = Axis([(at("17:15"), at("18:26")), (at("17:32"), at("18:43"))])!
        XCTAssertEqual([a.from, a.to], [at("17:15"), at("18:43")]); XCTAssertEqual(a.ticks, [at("17:30"), at("18:00"), at("18:30")])
        XCTAssertLessThanOrEqual(Axis([(at("00:01"), at("23:59"))])!.ticks.count, 4); XCTAssertEqual(Axis([(at("10:01"), at("10:08"))])!.ticks, [at("10:05")])
        XCTAssertNil(Axis([])); XCTAssertNil(Axis([(at("10:00"), at("10:00"))]))
        let b = Axis([(at("10:00"), at("11:00"))])!
        XCTAssertEqual([b.place(at("10:30")), b.place(at("09:00")), b.place(at("15:00"))], [0.5, 0, 1])
    }
    func testALongerWaitTakesMoreSpaceUpToALimit() {
        XCTAssertEqual([spaceFor(0), spaceFor(3), spaceFor(-2), spaceFor(300)], [0, 0, 0, 4]); XCTAssertLessThan(spaceFor(6), spaceFor(12))
    }
}

@MainActor final class TripsTests: XCTestCase {
    private let p = stop("א", 32, 34.8)
    private func t(_ id: String, _ start: String, _ minutes: Int, _ transfers: Int, _ walk: Int) -> Trip {
        trip([leg("WALK", p, p, at(start), minutes: walk), leg("BUS", p, p, at(start).addingTimeInterval(Double(walk) * 60), minutes: minutes - walk)], id: id, transfers: transfers)
    }
    func testSortAndMerge() {
        let a = t("a", "10:00", 60, 0, 12), b = t("b", "10:20", 40, 2, 5), c = t("c", "09:50", 60, 1, 5)
        XCTAssertEqual(Order.allCases.map { sortTrips([a, b, c], $0).map(\.id).joined() }, ["cab", "bca", "acb", "bca"])
        XCTAssertEqual(mergeTrips([a, b], [b, c]).map(\.id), ["a", "b", "c"])
        XCTAssertEqual([a.changes, c.changes, b.changes, trip([leg("WALK", p, p)]).changes], ["בלי החלפות", "החלפה אחת", "2 החלפות", "כל הדרך ברגל"])
    }
}

@MainActor final class ShareTests: XCTestCase {
    private let t = SharedTrip(from: Place(name: "הבימה & סביבה + עוד", lat: 32.0727, lon: 34.7795), to: Place(name: "תחנה #1", lat: 31.7885, lon: 35.203), at: date("2026-12-31T14:01:00.000Z"))
    private func changed(_ from: String, _ to: String) -> SharedTrip? { SharedTrip(URL(string: t.link.absoluteString.replacingOccurrences(of: from, with: to))!) }
    func testASharedTripSurvivesTheWayThroughALink() {
        XCTAssertEqual(SharedTrip(t.link), t); XCTAssertEqual(t.link.path + (t.link.query ?? ""), "/")
        XCTAssertEqual(SharedTrip(URL(string: t.link.absoluteString.replacingOccurrences(of: "https://kibi.hatom.im/", with: "kibi://trip"))!), t)
    }
    /// URLSearchParams in the web app writes a space as "+".
    func testALinkFromTheWebApp() {
        let s = SharedTrip(URL(string: "https://kibi.hatom.im/#from=32.07270%2C34.77950&fromName=%D7%90+%D7%91&to=31.78850%2C35.20300&toName=x%2By&at=2026-12-31T14%3A01%3A00.000Z")!)
        XCTAssertEqual(s?.from.name, "א ב"); XCTAssertEqual(s?.to.name, "x+y"); XCTAssertEqual(s?.at, t.at)
    }
    func testALinkThatMakesNoSenseIsIgnored() {
        XCTAssertNil(SharedTrip(URL(string: "https://kibi.hatom.im/")!)); XCTAssertNil(SharedTrip(URL(string: "https://kibi.hatom.im/#something")!))
        XCTAssertNotNil(changed("32.07270", "32.07271"))
        XCTAssertNil(changed("32.07270,34.77950", "48.85,2.35"), "Paris"); XCTAssertNil(changed("2026-12", "soon"))
        let long = SharedTrip(from: t.from, to: Place(name: String(repeating: "א", count: 500), lat: 32, lon: 35), at: t.at)
        XCTAssertEqual(SharedTrip(long.link)?.to.name.count, 80)
    }
}

@MainActor final class RidesTests: XCTestCase {
    private func ride(_ id: String, _ start: String, _ price: Double?) -> Ride { Ride(id: id, start: date(start), from: "א", to: "ב", lines: [.init(mode: "BUS", line: "5")], price: price) }
    func testARideKeepsTheNamesOfStopsOnly() {
        let a = stop("תחנה א", 32.08, 34.78), b = stop("תחנה ב", 32.07, 34.77)
        let t = trip([leg("WALK", stop("הבית שלי", 32.08, 34.78), a), leg("BUS", a, b, line: "5"), leg("WALK", b, stop("העבודה", 32.07, 34.77))]), r = t.logged!
        XCTAssertEqual([r.from, r.to], ["תחנה א", "תחנה ב"]); XCTAssertEqual(r.price, 8); XCTAssertFalse("\(r)".contains("הבית שלי")); XCTAssertEqual(r.id, t.logged!.id)
        XCTAssertNil(trip([leg("WALK", a, b)]).logged); XCTAssertNil(trip([leg("FERRY", a, b)]).logged!.price)
    }
    func testMonths() {
        XCTAssertEqual([monthOf(date("2026-12-31T21:59:00Z")), monthOf(date("2026-12-31T22:01:00Z"))], ["2026-12", "2027-01"])
        let m = byMonth([ride("a", "2026-12-01T08:00:00Z", 6.77), ride("b", "2027-01-02T08:00:00Z", 8), ride("c", "2026-12-20T08:00:00Z", 12.28), ride("d", "2026-12-10T08:00:00Z", nil)])
        XCTAssertEqual(m.map(\.id), ["2027-01", "2026-12"]); XCTAssertEqual(m.map(\.total), [8, 19.05]); XCTAssertEqual(m.map(\.unpriced), [0, 1]); XCTAssertEqual(m[1].rides.map(\.id).joined(), "cda")
    }
    func testBrokenSavedDataIsLeftOut() throws {
        let raw = #"[{"id":"a","start":"2026-12-01T08:00:00Z","from":"א","to":"ב","lines":[{"mode":"BUS","line":"5"}],"price":8},null,5,{"id":"x"}]"#
        XCTAssertEqual(try API.decoder.decode([Store.Lenient<Ride>].self, from: Data(raw.utf8)).compactMap(\.value), [ride("a", "2026-12-01T08:00:00Z", 8)])
    }
    func testTheFileOpensInExcel() {
        var r = ride("a", "2026-12-31T22:30:00Z", 14.5); r.from = "רש\"י"; r.to = "=1+1"
        let csv = toCsv([r, ride("b", "2026-12-01T08:00:00Z", nil)])
        XCTAssertTrue(csv.hasPrefix("\u{feff}"))
        XCTAssertEqual(csv.components(separatedBy: "\r\n").dropFirst().prefix(2), [#""2026-12-01","10:00","א","ב","אוטובוס 5","#, #""2027-01-01","00:30","רש""י","'=1+1","אוטובוס 5",14.5"#])
    }
}

@MainActor final class AlightTests: XCTestCase {
    private let a = stop("a", 32, 34.8), b = stop("b", 32.05, 34.8), c = stop("c", 32.05, 34.9)
    private func fix(_ p: Located, _ accuracy: Double = 20) -> Fix { Fix(lat: p.lat, lon: p.lon, accuracy: accuracy) }
    private func between(_ x: LegStop, _ y: LegStop, _ t: Double) -> Point { Point(lat: x.lat + (y.lat - x.lat) * t, lon: x.lon + (y.lon - x.lon) * t) }
    private func drive(_ rides: [Leg], _ from: Watch, _ x: LegStop, _ y: LegStop) -> (Watch, [Double]) {
        var w = from, alerts: [Double] = []
        for i in 0...200 {
            let p = between(x, y, Double(i) / 200), n = w.follow(rides, fix(p))
            if n.near && !(w.near && w.leg == n.leg) { alerts.append(metres(p, rides[n.leg].to)) }
            w = n
        }
        return (w, alerts)
    }
    func testTwoBusesGiveOneAlertEach() {
        let rides = [leg("BUS", a, b), leg("BUS", b, c)], (one, first) = drive(rides, Watch.begin(rides, fix(a))!, a, b)
        XCTAssertEqual(one.leg, 0); XCTAssertEqual(first.count, 1); XCTAssert(first[0] <= 500 && first[0] > 400)
        let (two, second) = drive(rides, one, b, c)
        XCTAssertEqual(two.leg, 1); XCTAssertEqual(second.count, 1); XCTAssertLessThanOrEqual(second[0], 500)
    }
    func testStayingOnEndsTheWatch() { let r = [leg("BUS", a, b)]; XCTAssertTrue(drive(r, Watch.begin(r, fix(a))!, a, stop("", 32.1, 34.8)).0.over) }
    func testDistances() {
        let train = leg("REGIONAL_RAIL", a, stop("", 32.5, 34.8))
        XCTAssertEqual([warnAt(train), warnAt(train, 40)], [3000, 4000])
        XCTAssertFalse(Watch.begin([leg("BUS", a, stop("", 32.004, 34.8))], fix(a))!.near)
        XCTAssertEqual(offRoute(leg("BUS", a, b), Point(lat: 32.02, lon: 34.81)), 944, accuracy: 5)
    }
    func testTurningItOnLater() {
        let r = [leg("BUS", a, b), leg("BUS", b, c)]
        XCTAssertEqual([fix(between(b, c, 0.5)), fix(b), fix(a)].map { Watch.begin(r, $0)!.leg }, [1, 1, 0])
    }
    func testARoughPositionChangesNothing() {
        let r = [leg("BUS", a, b)], w = Watch.begin(r, fix(a))!
        XCTAssertNil(Watch.begin(r, fix(b, 3000))); XCTAssertEqual(w.follow(r, fix(b, 3000)), w); XCTAssertEqual(w.follow(r, fix(b, -1)), w)
    }
    func testGotOffByHand() { let r = [leg("BUS", a, b), leg("BUS", b, c)], w = Watch.begin(r, fix(a))!.next(r); XCTAssertEqual(w.leg, 1); XCTAssertTrue(w.next(r).over) }
    func testTheTimeWindow() {
        let t = trip([leg("WALK", a, a, minutes: 5), leg("BUS", a, b, minutes: 25)])
        XCTAssertEqual(t.rides.count, 1); XCTAssertEqual(["07:00", "07:40", "09:00", "09:40"].map { t.isNow(at($0)) }, [false, true, true, false])
    }
}

@MainActor final class MapTests: XCTestCase {
    func testAMapAreaIsRoundedOutwards() {
        XCTAssertEqual(Box(south: 32.071, west: 34.769, north: 32.0801, east: 34.79).rounded.params, ["south": "32.07", "west": "34.76", "north": "32.09", "east": "34.79"])
    }
    func testTheStyleGetsHebrewNamesAndOurColours() throws {
        let raw = #"{"version":8,"layers":[{"id":"background","type":"background"},{"id":"w","type":"fill","source-layer":"water"},{"id":"n","type":"symbol","layout":{"text-field":["get","name:latin"]}},{"id":"ref","type":"symbol","layout":{"text-field":["get","ref"]}}]}"#
        let out = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(XCTUnwrap(MapStyle.prepare(Data(raw.utf8), dark: false)).utf8)) as? [String: Any]), l = try XCTUnwrap(out["layers"] as? [[String: Any]])
        XCTAssertEqual((l[1]["paint"] as? [String: Any])?["fill-color"] as? String, "#bbdde0")
        XCTAssertTrue("\(l[2]["layout"]!)".contains("name:he")); XCTAssertFalse("\(l[3]["layout"]!)".contains("name:he"))
        XCTAssertNil(MapStyle.prepare(Data("no".utf8), dark: true))
    }
}
