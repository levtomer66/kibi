import Network
import SwiftUI

let here = "המיקום שלי"

/// Everything that the screens show. The views call it and hold no data of their own.
@Observable final class AppModel {
    enum Screen: Equatable { case home, edit, stop, plan, trip, log }
    enum When: CaseIterable { case now, depart, arrive }
    enum Planning { case idle, busy, failed }
    enum Paging { case idle, earlier, later, failed }
    struct Focus: Equatable { var at: Point; var zoom: Double; var id = UUID() }
    struct Area: Equatable { var box: Box; var zoom: Double; var center: Point }
    struct Board { var list: [Departure]?; var failed = false; var loaded = Date.distantPast }
    struct Line: Equatable { var ref: String; var name: String }
    struct Toast: Identifiable { let id = UUID(); var text: String; var undo: (() -> Void)? }
    private struct Pages { var params: [String: String]; var from: Place; var to: Place; var earlier: String?; var later: String? }

    let location = Location(), reminders = Reminders()
    private(set) var saved = Store.read("saved", Saved.self) ?? Saved()
    private(set) var rides = Store.rides()
    private(set) var screen = Screen.home
    /// Moves on every 15 seconds, so that the minutes on the screen stay right.
    private(set) var now = Date.now
    private(set) var online = true
    var focus: Focus?
    var area: Area?
    private(set) var stops: [Stop] = []
    private(set) var vehicles: [Vehicle] = []
    private(set) var stopsFailed = false
    private(set) var liveFailed = false
    var bus: Vehicle?
    private(set) var stop: Stop?
    private(set) var boards: [String: Board] = [:]
    private(set) var estimates: [String: [Departure]] = [:]
    var line: Line?
    private(set) var from: Place?
    private(set) var to: Place?
    private(set) var when = When.now
    private(set) var at = Date.now
    private(set) var trips: [Trip]?
    private(set) var planning = Planning.idle
    private(set) var paging = Paging.idle
    private(set) var trip: Trip?
    private(set) var order = Order.time
    private var pages: Pages?
    private(set) var getOff: GetOff?
    private(set) var toasts: [Toast] = []
    var paying = false
    /// Where the rider was in a list, for going back.
    var scrolled: [Screen: Double] = [:]
    @ObservationIgnored private var run = 0
    @ObservationIgnored private let monitor = NWPathMonitor()

    init() {
        #if DEBUG
        // The simulator always has a connection, so tests say when there is none.
        if ProcessInfo.processInfo.environment["KIBI_OFFLINE"] != nil { online = false; return }
        #endif
        monitor.pathUpdateHandler = { @Sendable [weak self] path in
            let ok = path.status != .unsatisfied
            Task { @MainActor in self?.online = ok }
        }
        monitor.start(queue: .main)
    }
    func tick() { now = .now; reminders.look() }

    // MARK: Map

    /// Below this zoom the area holds too many stops and buses to be readable.
    var near: Bool { area.map { $0.zoom >= 13.5 && $0.box.north - $0.box.south < 0.1 && $0.box.east - $0.box.west < 0.1 } ?? false }
    var box: Box? { near ? area?.box.rounded : nil }
    enum Live: Equatable { case line(String), box(Box) }
    /// One line if the rider chose one, otherwise everything in view.
    var live: Live? { line.map { .line($0.ref) } ?? (screen == .trip ? nil : box.map { .box($0) }) }
    var age: Int? { typicalAge(vehicles.map(\.recordedAt), now) }
    var searchNear: Point { location.me ?? area?.center ?? Point(lat: 32.07, lon: 34.78) }

    func showMe() {
        if let me = location.me { focus = Focus(at: me, zoom: 15.5) }
        let known = location.me != nil
        location.locate { [weak self] in if !known { self?.focus = Focus(at: $0, zoom: 15.5) } }
    }
    func loadStops() async {
        guard let box else { stops = []; return }
        do { let s = try await API.stops(box); if !Task.isCancelled { stops = s; stopsFailed = false } } catch { if !Task.isCancelled { stopsFailed = true } }
    }
    @ObservationIgnored private var shownLive: Live?
    /// Runs until the map moves, the line changes or the app goes to the background.
    func followBuses() async {
        if live != shownLive { vehicles = []; bus = nil; shownLive = live }
        guard let live else { return }
        await every(30) {
            do {
                let v = switch live { case let .line(ref): try await API.vehicles(line: ref); case let .box(b): try await API.vehicles(b) }
                if Task.isCancelled { return }
                self.vehicles = v; self.bus = self.bus.flatMap { old in v.first { $0.id == old.id } }; self.liveFailed = false
            } catch { if !Task.isCancelled { self.liveFailed = true } }
        }
    }
    private func every(_ seconds: Double, _ load: () async -> Void) async {
        while !Task.isCancelled { await load(); try? await Task.sleep(for: .seconds(seconds)) }
    }

    // MARK: Stops

    /// The stops whose times are on the screen.
    var watched: [String] {
        if screen == .stop, let stop { return [stop.id] }
        if screen != .home { return [] }
        return saved.stops.enumerated().filter { i, s in i == 0 || saved.lines.contains { $0.stopId == s.id } }.map(\.element.id)
    }
    func followBoards() async {
        let ids = watched
        if ids.isEmpty { return }
        // Old times mislead, so they go before new ones are asked for.
        for id in ids where Date.now.timeIntervalSince(boards[id]?.loaded ?? .distantPast) > 60 { boards[id] = nil; estimates[id] = nil }
        await withTaskGroup(of: Void.self) { group in
            for id in ids {
                group.addTask { await self.followTimes(id) }
                // Apart, because positions take seconds to load.
                group.addTask { await self.followEstimates(id) }
            }
        }
    }
    private func followTimes(_ id: String) async {
        await every(30) {
            do { let list = try await API.departures(id); if !Task.isCancelled { animated { boards[id] = Board(list: list, loaded: .now) } } }
            catch { if !Task.isCancelled { boards[id, default: Board()].failed = true } }
        }
    }
    /// A failure only means that there are no estimates.
    private func followEstimates(_ id: String) async {
        await every(30) { let e = (try? await API.estimates(id)) ?? []; if !Task.isCancelled { animated { estimates[id] = e } } }
    }
    /// The next departures with our estimates, or nil before they arrive.
    func coming(_ id: String) -> [Departure]? { boards[id]?.list.map { withEstimates($0, estimates[id] ?? []).coming(now) } }

    func isSaved(_ s: Stop) -> Bool { saved.stops.contains { $0.id == s.id } }
    func isSaved(_ d: Departure) -> Bool { saved.lines.contains { $0.stopId == stop?.id && $0.key == d.key } }
    func save(_ change: (inout Saved) -> Void) { animated { change(&saved) }; Store.write(saved, "saved") }

    func toggle(_ s: Stop) { if isSaved(s) { remove(s) } else { save { $0.stops.append(s) } } }
    /// Following a line also saves its stop, because lines are shown under their stop.
    func toggle(_ d: Departure) {
        guard let stop else { return }
        let was = isSaved(d), known = isSaved(stop)
        save {
            if was { $0.lines.removeAll { $0.stopId == stop.id && $0.key == d.key }; return }
            if !known { $0.stops.append(stop) }
            $0.lines.append(FavLine(stopId: stop.id, line: d.line, headsign: d.headsign, mode: d.mode))
        }
    }
    /// Removes a stop with its lines. Undo puts back only these, so other changes made meanwhile stay.
    func remove(_ s: Stop) {
        guard let i = saved.stops.firstIndex(where: { $0.id == s.id }) else { return }
        let old = saved.stops[i], lines = saved.lines.filter { $0.stopId == s.id }
        save { $0.stops.remove(at: i); $0.lines.removeAll { $0.stopId == s.id } }
        toast("\(s.name) הוסרה") { [weak self] in
            self?.save { new in
                if !new.stops.contains(where: { $0.id == old.id }) { new.stops.insert(old, at: min(i, new.stops.count)) }
                for l in lines where !new.lines.contains(l) { new.lines.append(l) }
            }
        }
    }
    func remove(_ l: FavLine) {
        guard let i = saved.lines.firstIndex(of: l) else { return }
        save { $0.lines.remove(at: i) }
        toast("\(l.line.isEmpty ? l.headsign : "קו \(l.line)") הוסר") { [weak self] in
            self?.save { new in
                // The stop itself may be gone by now. A line without its stop would never be shown.
                if new.stops.contains(where: { $0.id == l.stopId }), !new.lines.contains(l) { new.lines.insert(l, at: min(i, new.lines.count)) }
            }
        }
    }
    func move(_ i: Int, by: Int) {
        guard saved.stops.indices.contains(i), saved.stops.indices.contains(i + by) else { return }
        save { $0.stops.swapAt(i, i + by) }
        AccessibilityNotification.Announcement("\(saved.stops[i + by].name), מקום \(i + by + 1) מתוך \(saved.stops.count)").post()
    }

    // MARK: Screens

    func open(_ s: Stop) {
        stop = s; line = nil; bus = nil; trip = nil; scrolled[.stop] = nil
        animated { screen = .stop }
        focus = Focus(at: Point(lat: s.lat, lon: s.lon), zoom: 16)
    }
    func show(_ s: Screen) { animated { screen = s } }
    func goHome() { resetTrips(); animated { screen = .home }; stop = nil; line = nil; trip = nil }
    func goBack() {
        if screen == .trip { animated { screen = .plan }; trip = nil; line = nil } else { goHome() }
    }
    func planTo(_ p: Place?) {
        location.locate(); resetTrips(); line = nil; stop = nil; to = p; scrolled[.plan] = nil
        animated { screen = .plan }
    }
    func open(_ t: Trip) { trip = t; line = nil; animated { screen = .trip } }
    /// Someone sent this rider a trip. It fills in the search; the rider still starts it.
    func open(_ url: URL) {
        guard let s = SharedTrip(url) else { return }
        planTo(s.to); from = s.from; trip = nil
        when = s.at > .now ? .depart : .now; at = max(s.at, .now)
    }
    func toggleLine(_ ref: String, _ name: String) { line = line?.ref == ref ? nil : Line(ref: ref, name: name) }

    // MARK: Trips

    var start: Place? { from ?? location.me.map { Place(name: here, lat: $0.lat, lon: $0.lon) } }
    var canSearch: Bool { start != nil && to != nil }
    var hasEarlier: Bool { pages?.earlier != nil }
    var hasLater: Bool { pages?.later != nil }
    private func resetTrips() { trips = nil; planning = .idle; paging = .idle; pages = nil; run += 1; scrolled[.plan] = nil }

    func setFrom(_ p: Place?) { resetTrips(); from = p }
    func setTo(_ p: Place?) { resetTrips(); to = p }
    func setWhen(_ w: When) { if w != .now, when == .now { at = .now.addingTimeInterval(3600) }; resetTrips(); animated { when = w } }
    func setAt(_ d: Date) { resetTrips(); at = d }
    func setOrder(_ o: Order) { animated { order = o } }

    /// Only when the rider presses the button: the free trip planner asks for few searches.
    func search() async {
        guard let start, let to, planning != .busy else { return }
        run += 1
        let mine = run
        planning = .busy; trips = nil; pages = nil; paging = .idle
        func p(_ x: Place) -> String { String(format: "%.5f,%.5f", x.lat, x.lon) }
        var params = ["from": p(start), "to": p(to)]
        if when != .now { params["time"] = at.ISO8601Format() }
        if when == .arrive { params["arriveBy"] = "1" }
        do {
            let found = try await API.plan(params)
            guard mine == run else { return }
            pages = Pages(params: params, from: start, to: to, earlier: found.earlier, later: found.later)
            animated { trips = found.trips; planning = .idle }
            AccessibilityNotification.Announcement("\(found.trips.count) מסלולים").post()
        } catch { if mine == run { planning = .failed } }
    }
    func more(_ side: Paging) async {
        guard let old = pages, paging == .idle || paging == .failed, let cursor = side == .earlier ? old.earlier : old.later else { return }
        let mine = run
        paging = side
        do {
            let found = try await API.plan(old.params.merging(["cursor": cursor]) { $1 })
            guard mine == run else { return }
            animated { trips = mergeTrips(trips ?? [], found.trips) }
            if side == .earlier { pages?.earlier = found.earlier } else { pages?.later = found.later }
            paging = .idle
        } catch { if mine == run { paging = .failed } }
    }
    /// The link and the words to send. The rider's own place is not called by its name.
    func share(_ t: Trip) -> (link: URL, text: String)? {
        guard let pages else { return nil }
        var from = pages.from
        if from.name == here { from.name = "נקודת המוצא" }
        let rides = t.rides.map { "\(kind($0.mode).name) \($0.line)".trimmingCharacters(in: .whitespaces) }.joined(separator: ", ")
        return (SharedTrip(from: from, to: pages.to, at: t.start).link,
                "נסיעה אל \(pages.to.name): יציאה ב־\(clock(t.start)), הגעה ב־\(clock(t.end)) (\(rides.isEmpty ? "הליכה" : rides))")
    }
    func keep(as key: WritableKeyPath<Saved, Place?>) {
        let old = saved[keyPath: key]
        guard let to else { return }
        save { $0[keyPath: key] = to }
        if let old, old.name != to.name { toast(key == \.home ? "כתובת הבית הוחלפה" : "כתובת העבודה הוחלפה") { [weak self] in self?.save { $0[keyPath: key] = old } } }
    }

    // MARK: Get off soon, ride log

    func watch(_ t: Trip) { getOff?.stop(); let g = GetOff(t, location); animated { getOff = g } }
    func stopWatching() { getOff?.stop(); animated { getOff = nil } }

    func isLogged(_ t: Trip) -> Bool { t.logged.map { r in rides.contains { $0.id == r.id } } ?? false }
    func toggleLogged(_ t: Trip) {
        guard let r = t.logged else { return }
        let was = isLogged(t)
        let ok = change(rides.filter { $0.id != r.id } + (was ? [] : [r]))
        toast(!ok ? "לא הצלחנו לשמור בטלפון" : was ? "הנסיעה הוסרה מהיומן" : "הנסיעה נוספה ליומן")
    }
    func remove(_ r: Ride) {
        guard let i = rides.firstIndex(where: { $0.id == r.id }) else { return }
        guard change(rides.filter { $0.id != r.id }) else { toast("לא הצלחנו למחוק"); return }
        toast("הנסיעה נמחקה") { [weak self] in
            guard let self, !rides.contains(where: { $0.id == r.id }) else { return }
            var all = rides; all.insert(r, at: min(i, all.count))
            if !change(all) { toast("לא הצלחנו לשחזר") }
        }
    }
    func removeAllRides() { toast(change([]) ? "היומן נמחק" : "לא הצלחנו למחוק") }
    private func change(_ new: [Ride]) -> Bool {
        guard Store.write(new, "rides") else { return false }
        animated { rides = new }
        return true
    }

    // MARK: Toasts

    func toast(_ text: String, undo: (() -> Void)? = nil) {
        let t = Toast(text: text, undo: undo)
        animated { toasts = (toasts + [t]).suffix(3) }
        AccessibilityNotification.Announcement(text).post()
        // VoiceOver needs more time to reach the button.
        let seconds = undo == nil ? 4.0 : UIAccessibility.isVoiceOverRunning ? 20 : 8
        Task { try? await Task.sleep(for: .seconds(seconds)); dismiss(t) }
    }
    func dismiss(_ t: Toast) { animated { toasts.removeAll { $0.id == t.id } } }
}
