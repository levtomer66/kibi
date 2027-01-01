import SwiftUI

enum Mood { case meh, stuck, asleep }

/// Kibi the bus, on a canvas of 220 by 150. Smiles in the light, also when something is wrong: then with a drop of sweat. Grumpy in the dark.
struct KibiDrawing: View {
    var mood = Mood.meh
    var dark: Bool

    var body: some View {
        Canvas { g, size in
            g.scaleBy(x: size.width / 220, y: size.width / 220)
            let ink = Color(hex: 0x14233f)
            func p(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: x, y: y) }
            func stroke(_ path: Path, _ w: Double = 6, fill: Color? = nil) {
                if let fill { g.fill(path, with: .color(fill)) }
                g.stroke(path, with: .color(ink), style: StrokeStyle(lineWidth: w, lineCap: .round, lineJoin: .round))
            }
            func curve(_ a: CGPoint, _ rest: (CGPoint, CGPoint)..., w: Double = 6, fill: Color? = nil) {
                stroke(Path { $0.move(to: a); for (control, to) in rest { $0.addQuadCurve(to: to, control: control) }; if fill != nil { $0.closeSubpath() } }, w, fill: fill)
            }
            func line(_ a: CGPoint, _ b: CGPoint, _ w: Double = 6) { stroke(Path { $0.move(to: a); $0.addLine(to: b) }, w) }
            func dot(_ x: Double, _ y: Double, _ r: Double, _ c: Color) { g.fill(Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)), with: .color(c)) }

            stroke(Path(roundedRect: CGRect(x: 14, y: 14, width: 192, height: 106), cornerRadius: 26), fill: Color(hex: 0xff6a45))
            stroke(Path(roundedRect: CGRect(x: 30, y: 30, width: 160, height: 50), cornerRadius: 14), fill: .white)
            line(p(110, 30), p(110, 80))
            if mood != .asleep {
                for x in [70.0, 150] { dot(x, dark ? 59 : 55, dark ? 11 : 14, ink); if !dark { dot(x + 4, 50, 4.5, .white) } }
            }
            switch (mood, dark) {
            case (.meh, true): line(p(30, 46), p(190, 46), 7); curve(p(86, 100), (p(110, 91), p(132, 103)))
            case (.stuck, true):
                line(p(34, 55), p(100, 42), 7); line(p(186, 55), p(120, 42), 7)
                curve(p(84, 104), (p(92, 94), p(100, 101)), (p(108, 108), p(116, 101)), (p(124, 94), p(132, 99)))
            case (.asleep, true): curve(p(54, 58), (p(70, 70), p(86, 58))); curve(p(134, 58), (p(150, 70), p(166, 58))); line(p(100, 100), p(120, 100))
            case (.meh, false): curve(p(82, 93), (p(110, 118), p(138, 93)), fill: .white)
            case (.stuck, false):
                curve(p(86, 97), (p(112, 113), p(134, 94)))
                curve(p(180, 36), (p(171, 48), p(180, 51)), (p(189, 48), p(180, 36)), w: 3, fill: Color(hex: 0x8fd3f4))
            case (.asleep, false): curve(p(54, 62), (p(70, 47), p(86, 62))); curve(p(134, 62), (p(150, 47), p(166, 62))); curve(p(90, 95), (p(110, 110), p(130, 95)))
            }
            for x in [60.0, 160] { dot(x, 122, 20, ink); dot(x, 122, 6, .white) }
            for x in [34.0, 186] { dot(x, 98, 6, Color(hex: 0xffe27a)) }
        }
        .aspectRatio(220 / 150, contentMode: .fit)
        .environment(\.layoutDirection, .leftToRight)
        .accessibilityHidden(true)
    }
}

/// Tapping Kibi switches between light and dark.
struct KibiButton: View {
    @Environment(\.colorScheme) private var scheme
    var mood = Mood.meh
    var width = 104.0
    var body: some View {
        Button { Theme.change(from: scheme) } label: { KibiDrawing(mood: mood, dark: scheme == .dark).frame(width: width) }
            .buttonStyle(Squash())
            .accessibilityLabel(scheme == .dark ? "קיבי: מעבר למצב בהיר" : "קיבי: מעבר למצב כהה")
    }
}

/// A word from Kibi.
struct Bubble: View {
    let text: String
    var body: some View {
        Text(text).rem(1.3, .bold).foregroundStyle(Color.onBrand).padding(.horizontal, 14).padding(.vertical, 7)
            .background(Color.brand, in: .rect(topLeadingRadius: 18, bottomLeadingRadius: 4, bottomTrailingRadius: 18, topTrailingRadius: 18))
    }
}

/// An empty or failed screen: Kibi, a word from it, and what the rider needs to know.
struct KibiSays: View {
    var mood = Mood.meh
    let say: String, text: String
    var body: some View {
        Beside {
            KibiButton(mood: mood)
            VStack(alignment: .leading, spacing: 8) { Bubble(text: say); Text(text).small().fixedSize(horizontal: false, vertical: true) }.frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.vertical, 14)
    }
}
