import SwiftUI

// Small parts that several screens share.

struct Squash: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.contentShape(.rect).scaleEffect(configuration.isPressed && !UIAccessibility.isReduceMotionEnabled ? 0.97 : 1).opacity(configuration.isPressed ? 0.8 : 1)
            .animation(.snappy(duration: 0.15), value: configuration.isPressed)
    }
}
/// A text button with a target of at least 44 points.
struct Plain: ButtonStyle {
    var color = Color.brand
    @Environment(\.isEnabled) private var on
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.rem(1.06, .semibold).foregroundStyle(color).padding(.horizontal, 6).frame(minWidth: 44, minHeight: 44).contentShape(.rect)
            .opacity(!on ? 0.35 : configuration.isPressed ? 0.5 : 1)
    }
}
struct Big: ButtonStyle {
    var main = true, color: Color = .ink
    @Environment(\.isEnabled) private var on
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.rem(1.06, .bold).multilineTextAlignment(.center).foregroundStyle(main ? (on ? Color.onBrand : .onButtonOff) : color)
            .padding(.horizontal, 16).padding(.vertical, 8).frame(maxWidth: .infinity, minHeight: 54)
            .background(main ? (on ? Color.brand : .buttonOff) : .card, in: .rect(cornerRadius: 27))
            .overlay { if !main { RoundedRectangle(cornerRadius: 27).strokeBorder(Color.rule, lineWidth: 1.5) } }
            .scaleEffect(configuration.isPressed && !UIAccessibility.isReduceMotionEnabled ? 0.98 : 1)
    }
}

/// Side by side, and below each other when the text is very large, so that words stay whole.
struct Beside<Content: View>: View {
    @Environment(\.dynamicTypeSize) private var size
    var spacing = 14.0
    @ViewBuilder var content: Content
    var body: some View {
        if size.isAccessibilitySize { VStack(alignment: .leading, spacing: 8) { content }.frame(maxWidth: .infinity, alignment: .leading) } else { HStack(spacing: spacing) { content } }
    }
}

/// Parts in rows, as words in a text.
struct Flow: Layout {
    var spacing = 8.0
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = rows(proposal.width ?? .infinity, subviews)
        return CGSize(width: rows.map(\.width).max() ?? 0, height: rows.reduce(0) { $0 + $1.height } + spacing * Double(max(0, rows.count - 1)))
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = b.minY
        for r in rows(b.width, subviews) {
            var x = b.minX
            for (i, s) in r.items { subviews[i].place(at: CGPoint(x: x, y: y + (r.height - s.height) / 2), proposal: ProposedViewSize(s)); x += s.width + spacing }
            y += r.height + spacing
        }
    }
    private func rows(_ width: Double, _ subviews: Subviews) -> [(items: [(Int, CGSize)], width: Double, height: Double)] {
        var out: [(items: [(Int, CGSize)], width: Double, height: Double)] = []
        for (i, v) in subviews.enumerated() {
            let s = v.sizeThatFits(ProposedViewSize(width: width.isFinite ? width : nil, height: nil))
            if let last = out.last, last.width + spacing + s.width <= width {
                out[out.count - 1].items.append((i, s)); out[out.count - 1].width += spacing + s.width; out[out.count - 1].height = max(last.height, s.height)
            } else { out.append(([(i, s)], s.width, s.height)) }
        }
        return out
    }
}

/// Places its parts on a time scale: `at` from 0 to 1, and for bars also how long. SwiftUI mirrors it for Hebrew.
struct Scale: Layout {
    struct Spot: LayoutValueKey { static let defaultValue: (at: Double, length: Double?, bottom: Double) = (0, nil, 0) }
    /// Room at both ends, so that half a badge fits.
    var inset = 0.0
    var height: Double
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { CGSize(width: proposal.replacingUnspecifiedDimensions().width, height: height) }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let w = b.width * (1 - 2 * inset), x0 = b.minX + b.width * inset
        for v in subviews {
            let (at, length, bottom) = v[Spot.self]
            if let length { v.place(at: CGPoint(x: x0 + at * w, y: b.midY), anchor: .leading, proposal: ProposedViewSize(width: length * w, height: b.height)); continue }
            let s = v.sizeThatFits(.unspecified)
            // Never past the sides, also with large text.
            let x = min(max(x0 + at * w, b.minX + s.width / 2), b.maxX - s.width / 2)
            v.place(at: CGPoint(x: x, y: b.maxY - bottom), anchor: .bottom, proposal: ProposedViewSize(s))
        }
    }
}
extension View {
    func spot(_ at: Double, length: Double? = nil, bottom: Double = 0) -> some View { layoutValue(key: Scale.Spot.self, value: (at, length, bottom)) }
}

struct Badge: View {
    let mode: String, line: String
    var wide = false
    var body: some View {
        let k = kind(mode)
        Text(k == .walk || line.isEmpty ? k.name : line).rem(1.06, .bold).lineLimit(1).fixedSize(horizontal: !wide, vertical: true).minimumScaleFactor(0.6).foregroundStyle(.white)
            .padding(.horizontal, 8).padding(.vertical, 3).frame(minWidth: 44, maxWidth: wide ? .infinity : nil).background(k.fill, in: .rect(cornerRadius: 9))
            .accessibilityLabel(line.isEmpty ? k.name : k == .other ? "קו \(line)" : "\(k.name) \(line)")
    }
}

/// Full is real time, dashed is an estimate, outlined is the timetable.
private struct Frame: ViewModifier {
    let d: Departure, radius: Double
    func body(content: Content) -> some View {
        let k = kind(d.mode)
        content.foregroundStyle(d.realTime ? .white : k.text).background(d.realTime ? k.fill : .card, in: .rect(cornerRadius: radius)).overlay {
            if !d.realTime { RoundedRectangle(cornerRadius: radius).strokeBorder(k.text, style: StrokeStyle(lineWidth: 2, dash: d.estimate != nil ? [5, 3.5] : [])) }
        }
    }
}
extension View { func sourced(_ d: Departure, _ radius: Double) -> some View { modifier(Frame(d: d, radius: radius)) } }

/// The minutes to wait in a square.
struct Cube: View {
    @Environment(AppModel.self) private var model
    let departure: Departure
    var low = false
    @ScaledMetric(relativeTo: .body) private var unit = 16.0
    var body: some View {
        let (text, minutes) = departure.waitShort(model.now), day = minutes ? "" : otherDay(departure.time, model.now)
        VStack(spacing: 0) {
            Text(text).rem(minutes && text.count < 3 ? 1.6 : 1.15, .bold).monospacedDigit().contentTransition(.numericText()).frame(height: unit * 1.85)
            if minutes || !day.isEmpty { Text(minutes ? "דק׳" : day).rem(0.8) }
        }
        .lineLimit(1).fixedSize().padding(.horizontal, unit * 0.45).padding(.vertical, 3).frame(minWidth: unit * 3.3, minHeight: unit * (low ? 2.7 : 3.1)).sourced(departure, 12)
        .dynamicTypeSize(...DynamicTypeSize.accessibility3)
        .accessibilityElement(children: .ignore).accessibilityLabel(departure.wait(model.now) + (day.isEmpty ? "" : " \(day)"))
    }
}

/// The next half hour at a stop, drawn to scale.
struct Ruler: View {
    @Environment(AppModel.self) private var model
    let departures: [Departure]
    @ScaledMetric(relativeTo: .body) private var unit = 16.0
    @State private var width = 300.0
    private func name(_ d: Departure) -> String { d.line.isEmpty ? kind(d.mode).name : d.line }

    var body: some View {
        let soon = departures.filter { !$0.cancelled && !$0.passed }.map { (d: $0, m: max(0, minutesUntil($0.time, model.now))) }.filter { $0.m <= rulerMinutes }.sorted { $0.m < $1.m }
        if soon.isEmpty { Text("אין יציאות בחצי השעה הקרובה.").small() } else {
            let inset = 0.07, perMinute = width * (1 - 2 * inset) / Double(rulerMinutes)
            let rows = inRows(soon.map { (Double($0.m), badge($0.d) / perMinute + 0.4) }, most: 3)
            let used = (rows.compactMap { $0 }.max() ?? 0) + 1, hidden = rows.count { $0 == nil }, step = unit * 1.95, foot = unit * 1.45
            VStack(alignment: .leading, spacing: 2) {
                Scale(inset: inset, height: step * Double(used) + unit * 2.1) {
                    Rectangle().fill(.clear).spot(0)
                    ForEach(Array(soon.enumerated()), id: \.element.d.id) { i, x in
                        if let row = rows[i] {
                            // The stem goes down to the line.
                            VStack(spacing: 0) {
                                Text(name(x.d)).rem(1.06, .bold).lineLimit(1).frame(width: badge(x.d), height: unit * 1.55).sourced(x.d, 9)
                                Rectangle().fill(kind(x.d.mode).text).frame(width: 2, height: unit * 0.55 + Double(row) * step)
                            }
                            .zIndex(Double(9 - row)).spot(Double(x.m) / Double(rulerMinutes), bottom: foot + 2)
                        }
                    }
                    ForEach([0, 10, 20, 30], id: \.self) { m in
                        Text(m == 0 ? "עכשיו" : m == 10 ? "10 דק׳" : "\(m)").rem(0.88).foregroundStyle(Color.soft).spot(Double(m) / Double(rulerMinutes))
                    }
                }
                .background(alignment: .bottom) { Capsule().fill(Color.rule).frame(height: 3).padding(.bottom, foot) }
                .onGeometryChange(for: Double.self) { $0.size.width } action: { width = $0 }
                Text(key(soon.map(\.d)) + (hidden > 0 ? " ועוד \(hidden)." : "")).small().fixedSize(horizontal: false, vertical: true)
            }
            .dynamicTypeSize(...DynamicTypeSize.accessibility2)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(soon.map { x in "\(kind(x.d.mode).name) \(x.d.line) \(x.m == 0 ? "עכשיו" : "בעוד \(x.m) דקות"), \(x.d.source)" }.joined(separator: ". "))
        }
    }
    private func badge(_ d: Departure) -> Double { max(unit * 2.1, (name(d) as NSString).size(withAttributes: [.font: UIFont.systemFont(ofSize: unit * 1.06, weight: .bold)]).width + unit * 0.8) }
    private func key(_ all: [Departure]) -> String {
        let key = [(all.contains { $0.realTime }, "מלא", "זמן אמת"), (all.contains { !$0.realTime && $0.estimate != nil }, "מקווקו", "הערכה"), (all.contains { !$0.realTime && $0.estimate == nil }, "מסגרת", "לפי הלוח")].filter(\.0)
        return key.count > 1 ? key.map { "\($0.1): \($0.2)." }.joined(separator: " ") : "\(key[0].2)."
    }
}

/// Grey rows in the shape of what is loading.
struct Skeleton: View {
    let rows: Int, height: Double
    @State private var dim = false
    var body: some View {
        VStack(spacing: 10) { ForEach(0..<rows, id: \.self) { _ in RoundedRectangle(cornerRadius: 18).fill(Color.line).frame(height: height) } }
            .opacity(dim ? 0.45 : 0.9).onAppear { if !UIAccessibility.isReduceMotionEnabled { withAnimation(.easeInOut(duration: 0.8).repeatForever()) { dim = true } } }
            .accessibilityElement().accessibilityLabel("טוענים")
    }
}

/// A choice between a few words, with a pill that glides to the chosen one.
struct Choice<Key: Hashable>: View {
    let label: String, options: [(key: Key, name: String)]
    let chosen: Key
    let pick: (Key) -> Void
    @Namespace private var space
    @Environment(\.dynamicTypeSize) private var size
    var body: some View {
        let layout = size >= .accessibility1 ? AnyLayout(VStackLayout(spacing: 4)) : AnyLayout(HStackLayout(spacing: 4))
        layout {
            ForEach(options, id: \.key) { o in
                Button { pick(o.key) } label: {
                    Text(o.name).rem(1.06, o.key == chosen ? .semibold : .regular).lineLimit(1).minimumScaleFactor(0.7).padding(.horizontal, 4).frame(maxWidth: .infinity, minHeight: 44).contentShape(.rect)
                        .background { if o.key == chosen { RoundedRectangle(cornerRadius: 20).fill(Color.chosen).shadow(color: .black.opacity(0.12), radius: 2, y: 1).matchedGeometryEffect(id: "pill", in: space) } }
                }
                .buttonStyle(.plain).accessibilityAddTraits(o.key == chosen ? .isSelected : [])
            }
        }
        .foregroundStyle(Color.ink).padding(4).background(Color.line, in: .rect(cornerRadius: 24))
        .accessibilityElement(children: .contain).accessibilityLabel(label)
    }
}
