import SwiftUI

struct RootView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var phase
    private struct Job: Equatable { var what: AnyHashable; var active: Bool; var online: Bool }
    private func job(_ what: some Hashable) -> Job { Job(what: AnyHashable(what), active: phase != .background, online: model.online) }

    var body: some View {
        @Bindable var model = model
        GeometryReader { g in
            let full = g.size.height + g.safeAreaInsets.top + g.safeAreaInsets.bottom
            ZStack(alignment: .bottom) {
                MapView(height: full).ignoresSafeArea().accessibilitySortPriority(-1)
                VStack(alignment: .leading, spacing: 6) { Tools(); Credit(); Notices() }.padding(.horizontal, 12).padding(.top, 4).frame(maxHeight: .infinity, alignment: .top).accessibilitySortPriority(2)
                Group {
                    if model.screen == .home { HomeView(most: full * 0.52) } else { Panel(full: full, bottom: g.safeAreaInsets.bottom) }
                }
                .transition(.move(edge: .bottom).combined(with: .opacity)).accessibilitySortPriority(1)
                Toasts()
            }
        }
        .foregroundStyle(Color.ink).tint(.brand)
        .sheet(isPresented: $model.paying) { PayView() }
        .onOpenURL { model.open($0) }
        .onAppear { Theme.apply(); model.showMe() }
        .onChange(of: phase) { if phase == .active { model.tick() } }
        .task(id: phase) { while !Task.isCancelled, phase != .background { try? await Task.sleep(for: .seconds(15)); model.tick() } }
        .task(id: job(model.box.map { "\($0)" } ?? "")) { if phase != .background { await model.loadStops() } }
        .task(id: job(model.live.map { "\($0)" } ?? "")) { if phase != .background { await model.followBuses() } }
        .task(id: job(model.watched)) { if phase != .background { await model.followBoards() } }
    }
}

private struct Tools: View {
    @Environment(AppModel.self) private var model
    private func round(_ w: Double) -> some View { Color.clear.frame(width: w, height: 48).card(24, floats: true) }
    var body: some View {
        HStack {
            Button { model.showMe() } label: { Image(systemName: "scope").font(.system(size: 22, weight: .medium)).frame(width: 48, height: 48).card(24, floats: true) }.accessibilityLabel("למיקום שלי")
            Spacer()
            KibiButton(width: 42).frame(width: 58, height: 48).card(24, floats: true)
            Spacer()
            Button { model.paying = true } label: { Text("תשלום").rem(1.06, .bold).padding(.horizontal, 22).frame(minHeight: 48).card(24, floats: true) }.dynamicTypeSize(...DynamicTypeSize.accessibility1)
        }
        .buttonStyle(Squash())
    }
}

/// The map's credits. They stay on every screen.
private struct Credit: View {
    var body: some View {
        HStack(spacing: 4) {
            Link("© OpenStreetMap", destination: URL(string: "https://www.openstreetmap.org/copyright")!)
            Text("·")
            Link("OpenFreeMap", destination: URL(string: "https://openfreemap.org")!)
        }
        .rem(0.72).tint(.ink).padding(.horizontal, 8).padding(.vertical, 3).background(Color.card.opacity(0.85), in: .rect(cornerRadius: 8))
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge).environment(\.layoutDirection, .leftToRight).frame(maxWidth: .infinity, alignment: .trailing)
    }
}

private struct Notices: View {
    @Environment(AppModel.self) private var model
    private var all: [String] {
        var n: [String] = []
        if !model.online { n.append("אין חיבור לרשת. אי אפשר להציג זמנים ומיקומים.") }
        else if model.liveFailed { n.append("מיקומי האוטובוסים לא זמינים כרגע") }
        if !model.liveFailed, let age = model.age, age >= 2 { n.append("האוטובוסים מוצגים במיקום מלפני כ־\(age) דק׳") }
        if model.online, model.stopsFailed { n.append("לא הצלחנו לטעון תחנות") }
        if model.area != nil, !model.near, model.screen == .home { n.append("מתקרבים במפה כדי לראות תחנות ואוטובוסים") }
        return n
    }
    var body: some View {
        VStack(spacing: 6) {
            ForEach(all, id: \.self) { Text($0).rem(0.88).multilineTextAlignment(.center).foregroundStyle(.white).padding(.horizontal, 14).padding(.vertical, 6).background(Color.pill, in: .rect(cornerRadius: 16)) }
        }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1).frame(maxWidth: .infinity).allowsHitTesting(false)
        .accessibilityElement(children: .combine).accessibilityIdentifier("notices").accessibilityAddTraits(.updatesFrequently)
    }
}

/// Everything except home: a sheet over the map with a title and a way back. Pulling it up gives more room.
private struct Panel: View {
    @Environment(AppModel.self) private var model
    let full: Double, bottom: Double
    @Environment(\.dynamicTypeSize) private var size
    @State private var tall: Bool?
    @State private var width = 390.0
    @GestureState private var pull = 0.0
    private var pinned: Bool { !size.isAccessibilitySize || model.getOff?.watch?.near == true }
    private var isTall: Bool { tall ?? [.plan, .edit, .log].contains(model.screen) }

    var body: some View {
        // The keyboard takes its room from the bottom, so the panel may not be higher than what is left.
        ViewThatFits(in: .vertical) { inner(full * (isTall ? 0.86 : 0.58) - pull); inner(nil) }
            .onChange(of: model.screen) { tall = nil }
    }
    private func inner(_ height: Double?) -> some View {
        VStack(spacing: 0) {
            VStack(spacing: 0) {
                Capsule().fill(Color.rule).frame(width: 38, height: 5).padding(.top, 8).padding(.bottom, 2).frame(maxWidth: .infinity)
                    .accessibilityElement().accessibilityLabel("גודל החלונית").accessibilityValue(isTall ? "גדול" : "בינוני").accessibilityAdjustableAction { d in animated { tall = d == .increment } }
                header.padding(.horizontal, 12).padding(.bottom, 6)
            }
            .background(Color.card).contentShape(.rect)
            .gesture(DragGesture(minimumDistance: 8).updating($pull) { v, s, _ in s = v.translation.height }.onEnded { v in
                animated { if v.predictedEndTranslation.height < -60 { tall = true } else if v.predictedEndTranslation.height > 60 { tall = false } }
            })
            // Stays in sight while the rider scrolls. Very large text needs the room, until it is time to get off.
            if pinned { GetOffCard().padding(.horizontal, 16).padding(.top, 10) }
            Remembers(screen: model.screen) { content.padding(16).padding(.bottom, bottom) }
        }
        .frame(minHeight: height == nil ? 0 : nil).frame(height: height.map { max(200, $0) })
        .background(Color.page).clipShape(.rect(topLeadingRadius: 22, topTrailingRadius: 22))
        .shadow(color: Color(hex: 0x12302f, 0.18), radius: 12, y: -4)
        .padding(.bottom, height == nil ? 0 : -bottom)
        .onGeometryChange(for: Double.self) { $0.size.width } action: { width = $0 }
        .gesture(back)
    }
    /// The swipe that iPhone riders expect, from the side where a Hebrew screen came from.
    private var back: some Gesture { DragGesture(minimumDistance: 20).onEnded { v in if v.startLocation.x > width - 28 || v.startLocation.x < 28, abs(v.translation.width) > 80, abs(v.translation.height) < 60, v.startLocation.x < 28 ? v.translation.width > 0 : v.translation.width < 0 { model.goBack() } } }

    @ViewBuilder private var header: some View {
        switch model.screen {
        case .stop:
            if let s = model.stop {
                Header(title: s.name, detail: s.code.map { "תחנה \($0)" }) {
                    let on = model.isSaved(s)
                    Button { model.toggle(s) } label: { Label(on ? "שמורה" : "שמירה", systemImage: on ? "star.fill" : "star").contentTransition(.symbolEffect(.replace)).modifier(ShortLabel()) }.accessibilityLabel(on ? "שמורה" : "שמירה").accessibilityAddTraits(on ? .isSelected : []).sensoryFeedback(.success, trigger: on) { !$0 && $1 }
                }
            }
        case .trip:
            if let t = model.trip {
                Header(title: duration(t.minutes), detail: "\(clock(t.start)) – \(clock(t.end))") {
                    if let s = model.share(t) { ShareLink(item: s.link, message: Text(s.text)) { Text("שיתוף") } }
                }
            }
        case .plan: Header(title: "תכנון נסיעה") {}
        case .edit: Header(title: "עריכת מועדפים") {}
        case .log: Header(title: "יומן נסיעות") {}
        case .home: EmptyView()
        }
    }
    @ViewBuilder private var content: some View {
        VStack(alignment: .leading, spacing: 12) {
            if !pinned { GetOffCard() }
            BusCard()
            switch model.screen {
            case .stop: StopView()
            case .plan: PlanView()
            case .trip: if let t = model.trip { TripView(trip: t) }
            case .edit: EditView()
            case .log: LogView()
            case .home: EmptyView()
            }
        }
    }
}

private struct Header<Action: View>: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var size
    let title: String
    var detail: String?
    @ViewBuilder var action: Action
    @AccessibilityFocusState private var focused: Bool
    var body: some View {
        let back = Button { model.goBack() } label: { Label("חזרה", systemImage: "chevron.backward") }
        let name = VStack(alignment: .leading, spacing: 0) {
            Text(title).rem(1.35, .bold).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader).accessibilityFocused($focused)
            if let detail { Text(detail).small() }
        }.frame(maxWidth: .infinity, alignment: .leading)
        Group {
            if size.isAccessibilitySize { VStack(alignment: .leading, spacing: 0) { HStack { back; Spacer(); action }; name.padding(.horizontal, 6) } } else { HStack(spacing: 6) { back; name; action } }
        }
        .buttonStyle(Plain())
        // Screen readers continue from the title of the new screen.
        .task(id: title) { try? await Task.sleep(for: .milliseconds(400)); focused = true }
    }
}

/// A scrolling list that comes back where the rider left it.
private struct Remembers<Content: View>: View {
    @Environment(AppModel.self) private var model
    let screen: AppModel.Screen
    @ViewBuilder var content: Content
    @State private var place = ScrollPosition()
    var body: some View {
        ScrollView { content.frame(maxWidth: .infinity, alignment: .leading) }
            .scrollPosition($place).scrollDismissesKeyboard(.immediately)
            .onScrollGeometryChange(for: Double.self) { $0.contentOffset.y } action: { old, new in if model.screen == screen, new != 0 || abs(old) < 40 { model.scrolled[screen] = new } }
            .task { if let y = model.scrolled[screen], y > 0 { place.scrollTo(y: y) } }
            .id(screen)
    }
}

private struct Toasts: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        VStack(spacing: 8) {
            ForEach(model.toasts) { t in
                HStack {
                    Text(t.text).rem(1).foregroundStyle(.white).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                    if let undo = t.undo { Button("ביטול") { undo(); model.dismiss(t) }.buttonStyle(Plain(color: .sun)) }
                }
                .padding(.horizontal, 16).padding(.vertical, 4).frame(minHeight: 50).background(Color.pill, in: .rect(cornerRadius: 16)).shadow(radius: 8, y: 3)
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .padding(.horizontal, 14).padding(.bottom, 10).accessibilitySortPriority(3)
    }
}

/// The bus that was touched on the map.
struct BusCard: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        if let b = model.bus {
            HStack(spacing: 12) {
                Badge(mode: b.mode, line: b.line)
                VStack(alignment: .leading, spacing: 2) {
                    Text(b.destination.isEmpty ? kind(b.mode).name : "לכיוון \(b.destination)").rem(1.06, .semibold)
                    Text([b.agency, "המיקום עודכן \(ago(b.recordedAt, model.now))"].filter { !$0.isEmpty }.joined(separator: " · ")).small()
                }.frame(maxWidth: .infinity, alignment: .leading)
                Button { animated { model.bus = nil } } label: { Image(systemName: "xmark") }.buttonStyle(Plain()).accessibilityLabel("סגירת פרטי האוטובוס")
            }
            .padding(.horizontal, 12).padding(.vertical, 6).card(floats: model.screen == .home).transition(.opacity)
        }
    }
}

/// Only the star when there is no room for the word.
private struct ShortLabel: ViewModifier {
    @Environment(\.dynamicTypeSize) private var size
    func body(content: Content) -> some View { if size.isAccessibilitySize { content.labelStyle(.iconOnly) } else { content.labelStyle(.titleAndIcon) } }
}
