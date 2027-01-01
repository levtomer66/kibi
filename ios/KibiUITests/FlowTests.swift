import CoreLocation
import XCTest

// The main flows of tests/walkthrough.spec.ts, in the app and against the same mock. Start ios/scripts/servers.sh first.
// With TEST_RUNNER_SHOTS=<folder> each test also leaves pictures there.

private let me = CLLocationCoordinate2D(latitude: 32.0765, longitude: 34.776)
private let centre = (name: "דיזנגוף סנטר/דיזנגוף", lat: 32.0755, lon: 34.7752)

@MainActor class KibiCase: XCTestCase {
    let app = XCUIApplication()
    private let server = ProcessInfo.processInfo.environment["PROXY"] ?? "http://localhost:3311"
    private var scenario = ""
    private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    override func setUp() async throws {
        continueAfterFailure = false
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: me.latitude, longitude: me.longitude))
    }
    /// `name` begins with what the proxy should change, and is different for every test.
    func launch(_ name: String, saved: String? = nil, rides: String? = nil, keep: Bool = false, location: Bool = true, env: [String: String] = [:], args: [String] = []) {
        scenario = name
        if app.state != .notRunning { app.terminate() }
        app.launchEnvironment = ["KIBI_API": "\(server)/\(name)", "KIBI_MAP_STYLE": ""].merging(env) { $1 }
        if !keep { app.launchEnvironment["KIBI_RESET"] = "1" }
        app.launchEnvironment["KIBI_SAVED"] = saved; app.launchEnvironment["KIBI_RIDES"] = rides
        app.launchArguments = args
        if !keep { app.resetAuthorizationStatus(for: .location) }
        app.launch()
        if !keep { answer(location ? 1 : 2) }
    }
    /// Answers the question of the phone by the place of the button, so that the language does not matter.
    func answer(_ n: Int) { let b = springboard.alerts.buttons.element(boundBy: n); if b.waitForExistence(timeout: 8) { b.tap() } }
    func outage(_ on: Bool) async throws { _ = try await URLSession.shared.data(from: URL(string: "\(server)/\(scenario)/break?v=\(on ? 1 : 0)")!) }
    func shot(_ name: String) {
        let s = XCUIScreen.main.screenshot()
        if let folder = ProcessInfo.processInfo.environment["SHOTS"] { try? s.pngRepresentation.write(to: URL(fileURLWithPath: folder).appending(path: "\(name).png")) }
        let a = XCTAttachment(screenshot: s); a.name = name; add(a)
    }

    /// SwiftUI puts invisible marks around names, to keep Hebrew and numbers in order. They may be anywhere.
    func says(_ part: String, whole: Bool = false) -> NSPredicate {
        let marks = "[\\u200e\\u200f\\u2066-\\u2069]*", body = marks + part.map { NSRegularExpression.escapedPattern(for: String($0)) }.joined(separator: marks) + marks
        return NSPredicate(format: "label MATCHES %@", whole ? body : "(?s).*\(body).*")
    }
    func both(_ a: NSPredicate, _ b: NSPredicate) -> NSPredicate { NSCompoundPredicate(andPredicateWithSubpredicates: [a, b]) }
    func has(_ id: String) -> NSPredicate { NSPredicate(format: "identifier == %@", id) }
    func button(_ part: String, whole: Bool = false) -> XCUIElement { app.buttons.matching(says(part, whole: whole)).firstMatch }
    func text(_ part: String) -> XCUIElement { app.descendants(matching: .any).matching(says(part)).firstMatch }
    func all(_ id: String) -> XCUIElementQuery { app.descendants(matching: .any).matching(identifier: id) }
    func see(_ e: XCUIElement, _ seconds: Double = 12, file: StaticString = #filePath, line: UInt = #line) { XCTAssertTrue(e.waitForExistence(timeout: seconds), "\(e) is missing", file: file, line: line) }
    func until(_ what: String, seconds: Double = 12, file: StaticString = #filePath, line: UInt = #line, _ test: () -> Bool) {
        let end = Date.now.addingTimeInterval(seconds)
        while !test() { if Date.now > end { XCTFail("not in time: \(what)", file: file, line: line); return }; RunLoop.current.run(until: .now + 0.2) }
    }
    func count(_ id: String, _ n: Int, file: StaticString = #filePath, line: UInt = #line) { until("\(n) of \(id), there are \(all(id).count)", file: file, line: line) { all(id).count == n } }
    /// Scrolls until the element can be touched.
    func reach(_ e: XCUIElement, file: StaticString = #filePath, line: UInt = #line) {
        see(e, file: file, line: line)
        for _ in 0..<8 where !e.isHittable || e.frame.maxY > app.frame.maxY - 30 { app.swipeUp(velocity: .slow) }
        XCTAssertTrue(e.isHittable, "\(e) cannot be reached", file: file, line: line)
    }

    /// Touches the stop on the map itself. The map glides to the rider first: 18% of the height above the middle.
    func openStop() {
        until("buses on the map") { (app.otherElements["map"].value as? String ?? "").hasPrefix("5") }
        let world = 512 * pow(2, 15.5), f = app.frame
        func y(_ lat: Double) -> Double { (1 - asinh(tan(lat * .pi / 180)) / .pi) / 2 * world }
        let x = f.midX + (centre.lon - me.longitude) / 360 * world, dy = y(centre.lat) - y(me.latitude)
        for _ in 0..<4 {
            app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: f.height * 0.32 + dy)).tap()
            if app.staticTexts[centre.name].waitForExistence(timeout: 3) { return }
        }
        XCTFail("the stop did not open")
    }
    func destination() {
        button("נו, לאן?").tap()
        let f = app.textFields["לאן"]; see(f); f.tap(); f.typeText("תחנה מרכזית")
        count("found", 2); let first = app.buttons.matching(identifier: "found").firstMatch
        if app.keyboards.firstMatch.exists, first.frame.maxY > app.keyboards.firstMatch.frame.minY - 50 { app.swipeUp(velocity: .slow) }   // very large text
        first.tap()
    }
    func search(_ n: Int = 2) { destination(); button("הצגת מסלולים").tap(); count("trip", n) }
    func trip(_ part: String) -> XCUIElement { app.buttons.matching(both(has("trip"), says(part))).firstMatch }
    /// The durations of the trips from top to bottom.
    var durations: [String] { all("trip").allElementsBoundByIndex.sorted { $0.frame.minY < $1.frame.minY }.map { String($0.label.split(separator: ",")[0].filter { !"\u{200e}\u{200f}".contains($0) }) } }

    /// No text may reach past the sides of the screen.
    func noOverflow(_ name: String, file: StaticString = #filePath, line: UInt = #line) throws {
        let w = app.frame.width
        func walk(_ s: XCUIElementSnapshot) -> [String] {
            if s.identifier == "map" { return [] }
            let out = [.staticText, .button, .textField].contains(s.elementType) && s.frame.width > 0 && (s.frame.minX < -1 || s.frame.maxX > w + 1)
            return (out ? ["\(s.label) \(s.frame)"] : []) + s.children.flatMap(walk)
        }
        XCTAssertEqual(walk(try app.snapshot()), [], name, file: file, line: line)
    }
}
private func stop(_ n: Int) -> String { #"{"id":"s\#(n)","name":"תחנה \#(n)","code":"\#(n)","lat":32.07,"lon":34.77}"# }
private let three = #"{"stops":[\#(stop(1)),\#(stop(2)),\#(stop(3))],"lines":[{"stopId":"s2","line":"5","headsign":"בת ים","mode":"BUS"}]}"#
private let dizengoff = #"{"stops":[{"id":"il-Israel-MOT_20001","name":"דיזנגוף סנטר/דיזנגוף","code":"20001","lat":32.0755,"lon":34.7752}],"lines":[]}"#

final class StopTests: KibiCase {
    func testTheMapShowsBusesAndTheirAge() throws {
        launch("plain-map"); see(text("מיקום מלפני כ־8 דק׳"))
        until("5 vehicles") { app.otherElements["map"].value as? String == "5 כלי רכב" }
        see(app.links["© OpenStreetMap"]); see(app.links["OpenFreeMap"]); try noOverflow("home"); shot("home-first")
    }
    func testAStopItsLineAndSavingIt() throws {
        launch("plain-stop"); openStop(); count("departure", 4)
        XCTAssertTrue(app.buttons.matching(both(has("line"), both(says("בת ים"), says("בוטל")))).firstMatch.exists)
        button("שמירה").tap(); see(button("שמורה")); try noOverflow("stop")
        app.buttons.matching(identifier: "line").firstMatch.tap()
        see(button("במפה: רק קו 5 (2)")); shot("stop-line")
        launch("plain-stop", keep: true); see(all("stop card").firstMatch); all("stop card").firstMatch.tap(); see(app.staticTexts[centre.name]); count("departure", 4)
    }
    func testAFavouriteLineAtHome() throws {
        launch("plain-fav"); openStop()
        button("מועדפים: קו 5").tap()
        see(button("שמורה")); button("חזרה").tap(); see(text("לפי הלוח")); try noOverflow("home"); shot("home-line")
        reach(button("עריכת מועדפים")); button("עריכת מועדפים").tap(); button("הסרה: קו 5").tap(); see(text("קו 5 הוסר"))
        button("ביטול").tap(); see(button("הסרה: קו 5"))
    }
    func testOneLineWithTwoDestinations() {
        launch("two"); openStop()
        button("מועדפים: קו 5 לכיוון בת ים").tap()
        XCTAssertTrue(button("מועדפים: קו 5 לכיוון בת ים").isSelected); XCTAssertFalse(button("מועדפים: קו 5 לכיוון תל אביב יפו, תחנה מרכזית").isSelected)
    }
    func testEstimatesAreARangeWithTheirOwnLabel() throws {
        launch("live-estimates", saved: dizengoff); see(text("מקווקו: הערכה"), 15); shot("home-live")
        all("stop card").firstMatch.tap(); count("departure", 6)
        see(button("הערכה, בלוח")); see(button("עד 4 דק׳")); see(button("6–13 דק׳")); see(button("זמן אמת")); try noOverflow("stop"); shot("stop-live")
    }
    func testReorderRemoveAndUndo() throws {
        launch("plain-edit", saved: three); reach(button("עריכת מועדפים")); button("עריכת מועדפים").tap()
        func names() -> [String] { all("my stop").allElementsBoundByIndex.map(\.label) }
        see(button("העברת תחנה 3 למעלה")); button("העברת תחנה 3 למעלה").tap(); until("moved") { names() == ["תחנה 1", "תחנה 3", "תחנה 2"] }
        XCTAssertFalse(button("העברת תחנה 1 למעלה").isEnabled); shot("edit")
        button("הסרה: תחנה 2", whole: true).tap(); until("removed") { names() == ["תחנה 1", "תחנה 3"] }
        button("הסרה: תחנה 1", whole: true).tap(); until("removed") { names() == ["תחנה 3"] }
        // The older one brings back its line too, and leaves the newer removal alone.
        button("ביטול", whole: true).tap(); until("back") { names() == ["תחנה 3", "תחנה 2"] }; see(button("הסרה: קו 5"))
        let home = app.textFields["הבית"]; home.tap(); home.typeText("תחנה"); count("found", 2); app.buttons.matching(identifier: "found").firstMatch.tap(); try noOverflow("edit")
        see(button("ניקוי הבית")); button("ניקוי הבית").tap(); until("cleared") { !button("ניקוי הבית").exists }
    }
    func testAnOutageIsExplained() async throws {
        launch("plain-outage", saved: dizengoff); see(text("מסגרת").exists ? text("מסגרת") : text("לפי הלוח."))
        try await outage(true)
        launch("plain-outage", keep: true); see(text("מיקומי האוטובוסים לא זמינים כרגע")); see(text("לא הצלחנו לטעון תחנות")); see(text("אין זמנים כרגע"))
        all("stop card").firstMatch.tap(); see(text("זמני התחנה לא זמינים כרגע")); shot("stop-failed"); button("חזרה").tap()
        button("נו, לאן?").tap(); let f = app.textFields["לאן"]; see(f); f.tap(); f.typeText("תחנה"); see(text("החיפוש לא זמין כרגע"))
        try await outage(false); f.typeText(" מרכזית"); count("found", 2); app.buttons.matching(identifier: "found").firstMatch.tap()
        try await outage(true); button("הצגת מסלולים").tap(); see(text("תכנון הנסיעה לא זמין כרגע")); shot("plan-failed"); try await outage(false)
    }
    func testWithoutAConnection() {
        launch("plain-offline", saved: dizengoff); see(all("stop card").firstMatch)
        launch("plain-offline-down", keep: true, env: ["KIBI_OFFLINE": "1", "KIBI_API": "http://localhost:9"])
        see(text("אין חיבור לרשת. אי אפשר להציג זמנים ומיקומים.")); all("stop card").firstMatch.tap(); see(text("אין חיבור לרשת, ולכן אין זמנים.")); shot("offline")
    }
    func testKibiSwitchesTheLook() {
        launch("plain-kibi"); let kibi = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'קיבי:'")).firstMatch
        see(kibi); let before = kibi.label; kibi.tap(); until("switched") { kibi.label != before }; shot("kibi")
        launch("plain-kibi", keep: true); until("still switched") { kibi.exists && kibi.label != before }
        kibi.tap(); until("back") { kibi.label == before }
    }
}

final class TripTests: KibiCase {
    func testASearchATripAndSavingHome() throws {
        launch("plain-plan"); destination(); XCTAssertEqual(app.textFields["מאיפה"].value as? String, "המיקום שלי")
        button("שמירה כבית").tap(); see(button("✓ נשמר כבית")); button("הצגת מסלולים").tap(); count("trip", 2); try noOverflow("plan"); shot("plan")
        trip("1:11").tap(); see(app.staticTexts["1:11 שע׳"]); count("step", 4); see(text("480")); see(text("מחיר משוער: 19")); shot("trip"); try noOverflow("trip")
        button("איפה האוטובוס?").tap(); see(button("הסתרת האוטובוסים (2)"))
        launch("plain-plan", keep: true); see(button("תחנה מרכזית ירושלים"))
    }
    func testSortingAndMoreTrips() {
        launch("plain-sort"); search(); until("by time") { durations == ["57 דק׳", "1:11 שע׳"] || durations == ["1:11 שע׳", "57 דק׳"] }
        app.buttons["מהיר"].tap(); until("fast, now \(durations)") { durations == ["57 דק׳", "1:11 שע׳"] }
        app.buttons["החלפות"].tap(); until("changes, now \(durations)") { durations == ["1:11 שע׳", "57 דק׳"] }
        app.buttons["שעה"].tap(); button("מוקדם יותר").tap(); count("trip", 3); until("earlier first") { durations.first == "1:00 שע׳" }
        reach(button("מאוחר יותר")); button("מאוחר יותר").tap(); count("trip", 4); until("the mock has no more") { !button("מאוחר יותר").exists }
    }
    func testPrices() throws {
        launch("prices"); search(); see(trip("מחיר משוער: 57")); see(app.buttons.matching(both(says("ייתכן שהשתנה"), says("חופשי יומי: 37.50"))).firstMatch)
        trip("57").tap(); see(text("ב־25.1.2027 תוכנן עדכון מחירים")); see(text("חופשי יומי עולה פחות: 37.50")); button("חזרה").tap()
        count("trip", 2); app.buttons.matching(both(has("trip"), NSCompoundPredicate(notPredicateWithSubpredicate: says("מחיר")))).firstMatch.tap(); see(text("אין לנו הערכת מחיר לנסיעה הזאת."))
    }
    func testASharedTripFillsInTheSearchOnly() {
        launch("plain-share"); see(button("נו, לאן?"))
        app.open(URL(string: "kibi://trip#from=32.07270,34.77950&fromName=%D7%90&to=31.78850,35.20300&toName=%D7%AA%D7%97%D7%A0%D7%94&at=2027-06-01T08:00:00Z")!)
        let to = app.textFields["לאן"]; see(to); XCTAssertEqual(to.value as? String, "תחנה"); XCTAssertEqual(app.textFields["מאיפה"].value as? String, "א")
        XCTAssertTrue(button("הצגת מסלולים").isEnabled); XCTAssertEqual(all("trip").count, 0); see(app.datePickers.firstMatch); shot("plan-later")
    }
    func testTheRideLog() throws {
        launch("plain-log"); search(); trip("1:11").tap(); reach(button("הוספה ליומן הנסיעות")); button("הוספה ליומן הנסיעות").tap(); see(button("✓ ביומן הנסיעות"))
        launch("plain-log", keep: true); reach(button("יומן נסיעות")); button("יומן נסיעות").tap(); count("total", 1); XCTAssertTrue(all("total").firstMatch.label.hasPrefix("19")); try noOverflow("log"); shot("log")
        button("מחיקה: ").tap(); see(text("היומן ריק")); button("ביטול").tap(); see(all("total").firstMatch)
        reach(button("מחיקת כל היומן")); button("מחיקת כל היומן").tap(); see(app.alerts.firstMatch); app.alerts.buttons["ביטול"].tap(); see(all("total").firstMatch)
        button("מחיקת כל היומן").tap(); app.alerts.buttons["מחיקת הכול"].tap(); see(text("היומן ריק"))
    }
    func testGetOffSoon() async throws {
        launch("plain-alight"); search(); trip("57").tap(); reach(button("התראה לפני הירידה")); button("התראה לפני הירידה").tap()
        func go(_ lat: Double, _ lon: Double) { XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: lat, longitude: lon)) }
        see(text("נודיע לפני הירידה")); app.swipeDown(); see(text("בקו ישר")); shot("get-off")
        go(32.0815, 34.7815); see(text("יורדים בקרוב: אבן גבירול/בן גוריון"), 20); shot("get-off-near")
        button("ירדתי").tap(); see(text("נודיע לפני הירידה בתחנה מרכזית ירושלים")); app.buttons["חזרה"].firstMatch.tap()
        go(31.7885, 35.203); see(text("יורדים בקרוב: תחנה מרכזית ירושלים"), 20); button("ירדתי").tap(); see(text("הנסיעה הסתיימה")); button("סגירה").tap()
        until("gone") { !text("הנסיעה הסתיימה").exists }
    }
    func testAReminderIsSetKeptAndCancelled() {
        launch("later-remind"); search(); trip("1:11").tap(); reach(button("10 דק׳ לפני")); button("10 דק׳ לפני").tap(); answer(1)
        see(text("תזכורת ב־")); shot("reminder")
        launch("later-remind", keep: true); see(text("תזכורת ב־")); see(text("אוטובוס 480")); button("ביטול התזכורת").tap(); until("cancelled") { !text("תזכורת ב־").exists }
    }
    func testAReminderArrives() {
        launch("soon-remind"); search(); trip("1:11").tap(); reach(button("5 דק׳ לפני")); button("5 דק׳ לפני").tap(); answer(1); see(text("תזכורת ב־"))
        XCUIDevice.shared.press(.home)
        let n = XCUIApplication(bundleIdentifier: "com.apple.springboard").descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'יוצאים בעוד 5 דקות'")).firstMatch
        see(n, 130); shot("notification")
    }
    func testThePaymentSheet() {
        launch("plain-pay"); button("תשלום").tap(); see(app.staticTexts["תשלום על הנסיעה"]); see(button("הופאון")); see(button("Moovit")); shot("pay"); button("סגירה").tap(); until("closed") { !button("Moovit").exists }
    }
    func testWithoutALocationTheStartIsChosen() {
        launch("plain-nowhere", location: false); button("נו, לאן?").tap(); see(app.textFields["מאיפה"]); let v = app.textFields["מאיפה"].value as? String
        XCTAssertTrue(v == "" || v == "כתובת, מקום או תחנה", v ?? ""); see(text("אין גישה למיקום"))
    }
}

final class LookTests: KibiCase {
    private let size = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
    func testVeryLargeText() throws {
        launch("live-large", saved: dizengoff, args: size); see(text("מקווקו"), 15); shot("large-home"); try noOverflow("home")
        all("stop card").firstMatch.tap(); see(button("הערכה, בלוח")); shot("large-stop"); app.swipeUp(); shot("large-stop-2"); try noOverflow("stop")
    }
    func testVeryLargeTextInTrips() throws {
        launch("plain-large", args: size); destination(); app.swipeUp(); reach(button("הצגת מסלולים")); shot("large-plan"); button("הצגת מסלולים").tap(); count("trip", 2)
        reach(trip("1:11")); shot("large-trips"); try noOverflow("plan"); trip("1:11").tap(); see(app.staticTexts["1:11 שע׳"]); app.swipeUp(); shot("large-trip"); try noOverflow("trip")
    }
    /// Apple's own check, without the map: it is a picture, and the panel offers the same stops as a list.
    private var found: [String] = []
    private func audit(_ name: String) throws {
        try app.performAccessibilityAudit(for: [.sufficientElementDescription, .hitRegion, .trait, .textClipped]) { issue in
            guard let e = issue.element else { return true }
            let f = e.frame, map = e.elementType == .other || e.label.hasPrefix("אוטובוס קו") || e.label == "רכבת" || e.label == "המיקום שלי"
            // Links inside the credits are words in a text.
            if map || e.elementType == .link || f.isEmpty { return true }
            self.found.append("\(name): \(issue.compactDescription) | \(e.label.prefix(60)) | \(f)")
            return true
        }
    }
    func testAccessibility() throws {
        launch("live-audit", saved: dizengoff); see(text("מקווקו"), 15); try audit("home"); all("stop card").firstMatch.tap(); see(button("הערכה, בלוח")); try audit("stop")
        button("חזרה").tap(); search(); try audit("plan"); trip("1:11").tap(); see(app.staticTexts["1:11 שע׳"]); try audit("trip")
        XCTAssertEqual(found, [])
    }
}
