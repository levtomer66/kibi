import SwiftUI

/// Cards that float on the map, so that the map stays usable above them.
struct HomeView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var size
    /// The most height that the cards may take.
    let most: Double
    @State private var content = 400.0
    @State private var place = ScrollPosition()
    @State private var nearby = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                GetOffCard(); BusCard(); ReminderCard()
                if let first = model.saved.stops.first { StopCard(stop: first) } else { hello }
                Button { model.planTo(nil) } label: {
                    HStack(spacing: 12) { Image(systemName: "magnifyingglass").fontWeight(.bold); Text("נו, לאן?"); if !size.isAccessibilitySize { Typed(words: ["דיזנגוף", "עבודה", "קיבינימט", "טיזנאמו"]).lineLimit(1).minimumScaleFactor(0.7).accessibilityHidden(true) }; Spacer(minLength: 0) }
                        .rem(1.3, .bold).foregroundStyle(Color.onBrand).padding(.horizontal, 22).frame(maxWidth: .infinity, minHeight: 62).card(31, .brand, floats: true)
                }
                .buttonStyle(Squash()).accessibilityLabel("נו, לאן?")
                Beside(spacing: 10) { pinned("הבית", model.saved.home); pinned("העבודה", model.saved.work) }
                ForEach(model.saved.stops.dropFirst()) { StopCard(stop: $0) }
                more
            }
            .padding(.horizontal, 14).padding(.top, 16).padding(.bottom, 8)
            .onGeometryChange(for: Double.self) { $0.size.height } action: { content = $0 }
        }
        .scrollPosition($place).scrollIndicators(.hidden)
        .onScrollGeometryChange(for: Double.self) { $0.contentOffset.y } action: { if model.screen == .home { model.scrolled[.home] = $1 } }
        .task { if let y = model.scrolled[.home], y > 0 { place.scrollTo(y: y) } }
        .frame(height: min(content, most))
        .mask { VStack(spacing: 0) { LinearGradient(colors: [.clear, .black], startPoint: .top, endPoint: .bottom).frame(height: 16); Rectangle().ignoresSafeArea() } }
    }

    private var hello: some View {
        Beside(spacing: 12) {
            KibiButton(width: 112)
            VStack(alignment: .leading, spacing: 6) { Bubble(text: "אני קיבי."); Text("נגיעה בתחנה במפה מציגה את האוטובוסים הקרובים. אפשר לשמור תחנות שחוזרים אליהן.").small().fixedSize(horizontal: false, vertical: true) }.frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, 16).padding(.vertical, 14).card(floats: true)
    }
    private func pinned(_ name: String, _ p: Place?) -> some View {
        Button { if let p { model.planTo(p) } else { model.show(.edit) } } label: {
            VStack(alignment: .leading, spacing: 0) { Text(name).rem(1.06, .bold); Text(p?.name ?? "הוספת כתובת").small().lineLimit(1) }
                .padding(.horizontal, 20).padding(.vertical, 6).frame(maxWidth: .infinity, minHeight: 54, alignment: .leading).card(27, floats: true)
        }
        .buttonStyle(Squash()).accessibilityElement(children: .combine)
    }
    private var more: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button { model.show(.edit) } label: { HStack { Text("מועדפים").foregroundStyle(Color.ink); Spacer(); Text("עריכה") }.frame(maxWidth: .infinity) }.buttonStyle(Plain()).accessibilityLabel("עריכת מועדפים")
            if !model.stops.isEmpty {
                DisclosureGroup(isExpanded: Binding { nearby } set: { v in animated { nearby = v } }) {
                    VStack(spacing: 0) {
                        ForEach(model.stops.sorted { metres(model.searchNear, $0) < metres(model.searchNear, $1) }.prefix(8)) { s in
                            Divider().overlay(Color.line)
                            Button { model.open(s) } label: {
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(s.name).rem(1.06, .semibold)
                                    Text([s.code.map { "תחנה \($0)" }, model.location.me.map { "\(rounded(metres($0, s) / 10) * 10) מ׳ ממך" }].compactMap(\.self).joined(separator: " · ")).small()
                                }.multilineTextAlignment(.leading).foregroundStyle(Color.ink).padding(.vertical, 8).frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
                            }.buttonStyle(Squash())
                        }
                    }
                } label: { Text("תחנות קרובות ברשימה").rem(1.06, .semibold).foregroundStyle(Color.brand).frame(minHeight: 44) }
                .padding(.horizontal, 6)
            }
            Button { model.show(.log) } label: {
                HStack { Text("יומן נסיעות"); Spacer(); if let m = byMonth(model.rides).first(where: { $0.id == monthOf(model.now) }) { Text("החודש: \(shekels(m.total))").small() } }.frame(maxWidth: .infinity)
            }.buttonStyle(Plain())
            Credits().padding(.horizontal, 6).padding(.top, 8)
        }
        .padding(.horizontal, 10).padding(.top, 6).padding(.bottom, 14).card(floats: true)
    }
}

/// Transitous and the others give their data for free, and ask to be named.
private struct Credits: View {
    var body: some View {
        Text("מסלולים: [Transitous](https://transitous.org/sources/) · מיקומים: [דאטאבוס, הסדנא לידע ציבורי](https://open-bus.hasadna.org.il/) · מפה: [OpenFreeMap](https://openfreemap.org), [OpenMapTiles](https://openmaptiles.org), [OpenStreetMap](https://www.openstreetmap.org/copyright), [MapLibre](https://maplibre.org) · נתוני משרד התחבורה · [בדיקת מערכת](https://kibi.hatom.im/status) · [קוד המקור](https://github.com/levtomer66/kibi)")
            .rem(0.78).foregroundStyle(Color.soft).tint(.brand).lineSpacing(4).fixedSize(horizontal: false, vertical: true)
    }
}

/// One of the rider's stops, with the next times.
private struct StopCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var size
    let stop: Stop
    var body: some View {
        let lines = model.saved.lines.filter { $0.stopId == stop.id }, board = model.boards[stop.id], failed = board?.failed == true
        // With chosen lines only those, otherwise everything that leaves from the stop.
        let shown = failed ? nil : model.coming(stop.id)?.filter { d in lines.isEmpty || lines.contains { $0.key == d.key } }
        Button { model.open(stop) } label: {
            VStack(alignment: .leading, spacing: 8) {
                Beside(spacing: 10) { Text(stop.name).rem(1.12, .bold).frame(maxWidth: size.isAccessibilitySize ? nil : .infinity, alignment: .leading); if let c = stop.code { Text("תחנה \(c)").small() } }
                if model.watched.contains(stop.id) {
                    if let shown { Ruler(departures: shown) } else if failed { if lines.isEmpty { Text("אין זמנים כרגע").small() } } else { Skeleton(rows: 1, height: 64) }
                }
                if lines.isEmpty, let shown {
                    let next = shown.filter { !$0.cancelled && !$0.passed }.prefix(4)
                    if size.isAccessibilitySize { Flow(spacing: 10) { ForEach(next) { d in VStack(spacing: 4) { Badge(mode: d.mode, line: d.line); Cube(departure: d, low: true) } } } }
                    else { HStack(spacing: 8) { ForEach(next) { d in VStack(spacing: 4) { Badge(mode: d.mode, line: d.line, wide: true); Cube(departure: d, low: true) }.fixedSize(horizontal: false, vertical: true) } } }
                }
                ForEach(lines.prefix(3), id: \.self) { l in Line(line: l, next: shown?.filter { $0.key == l.key && !$0.passed }.prefix(2).map(\.self), failed: failed) }
                if lines.count > 3 { Text("ועוד \(lines.count == 4 ? "קו אחד" : "\(lines.count - 3) קווים")").small() }
            }
            .multilineTextAlignment(.leading).padding(.horizontal, 16).padding(.vertical, 13).frame(maxWidth: .infinity, alignment: .leading).card(floats: true)
        }
        .buttonStyle(Squash()).accessibilityIdentifier("stop card")
    }
}

/// A chosen line with its next two times.
private struct Line: View {
    let line: FavLine, next: [Departure]?, failed: Bool
    var body: some View {
        Beside(spacing: 10) {
            Badge(mode: line.mode, line: line.line)
            Text(line.headsign).rem(1.06).frame(maxWidth: .infinity, alignment: .leading)
            VStack(alignment: .trailing, spacing: 2) {
                if let next, let first = next.first {
                    HStack(spacing: 6) { ForEach(next) { d in if d.cancelled { Text("\(clock(d.time)) ") + Text("בוטל").foregroundStyle(Color.offText) } else { Cube(departure: d) } } }.rem(1.06, .semibold)
                    Text(first.estimate != nil ? "הערכה" : first.source).small(first.realTime ? .liveText : .soft)
                } else { Text(failed ? "אין זמנים כרגע" : next == nil ? "טוענים…" : "אין יציאה קרובה").small() }
            }
        }
    }
}

/// Types the words one after the other, as decoration. After a few rounds it rests on the last word.
private struct Typed: View {
    let words: [String]
    @State private var text = ""
    @State private var resting = false
    @State private var blink = false
    var body: some View {
        HStack(spacing: 2) { Text(text).fontWeight(.semibold).opacity(0.85); if !resting { Rectangle().frame(width: 2, height: 20).opacity(blink ? 0 : 1) } }
            .accessibilityHidden(true)
            .task {
                if UIAccessibility.isReduceMotionEnabled { text = words[0]; resting = true; return }
                for turn in 0..<words.count * 3 {
                    let word = words[turn % words.count]
                    for n in 1...word.count { text = String(word.prefix(n)); await pause(95) }
                    if turn == words.count * 3 - 1 || Task.isCancelled { break }
                    for _ in 0..<4 { blink.toggle(); await pause(425) }
                    for n in (0..<word.count).reversed() { text = String(word.prefix(n)); await pause(45) }
                }
                resting = true
            }
    }
    private func pause(_ ms: Int) async { try? await Task.sleep(for: .milliseconds(ms)) }
}
