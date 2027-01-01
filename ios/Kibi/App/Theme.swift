import SwiftUI

// The colours of app/globals.css. The fills under white text are the same in both themes; `text` versions are for the page itself.

extension Color {
    init(hex: UInt32, _ alpha: Double = 1) { self.init(.sRGB, red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255, opacity: alpha) }
    private static func two(_ light: UInt32, _ dark: UInt32) -> Color {
        let light = UIColor(Color(hex: light)), dark = UIColor(Color(hex: dark))
        // SwiftUI also asks for colours from other threads, so this may not belong to the main one.
        return Color(uiColor: UIColor { @Sendable in $0.userInterfaceStyle == .dark ? dark : light })
    }
    static let ink = two(0x12302f, 0xe4f1ef), soft = two(0x4a6563, 0xa3bcb9), line = two(0xd9e6e4, 0x2a4344), page = two(0xf4f8f7, 0x0c1a1b)
    static let card = two(0xffffff, 0x172b2c), pick = two(0xfff0c9, 0x40371a), brand = two(0x0b5c58, 0x7fd6c9), onBrand = two(0xffffff, 0x0a2423)
    static let rule = two(0xc3d8d5, 0x365455), buttonOff = two(0xb4c6c4, 0x35504f), onButtonOff = two(0x12302f, 0xdbe9e7)
    static let pill = two(0x12302f, 0x2a4748), chosen = two(0xffffff, 0x44696a), sun = Color(hex: 0xf2b705)
    static let warnText = two(0x855700, 0xf2b705), offText = two(0xc4302b, 0xff9a92), liveText = two(0x0a7a4b, 0x5fd39a)
    static let edge = Color(uiColor: UIColor { @Sendable in $0.userInterfaceStyle == .dark ? UIColor(red: 0x34 / 255, green: 0x51 / 255, blue: 0x52 / 255, alpha: 1) : .clear })
    fileprivate static let busText = liveText, railText = two(0x1d5fc4, 0x8ab8ff), tramText = offText, otherText = two(0x7a4fb5, 0xc3a3f0), walkText = two(0x5b7270, 0xa3bcb9)
}
extension Kind {
    /// Under white text.
    var fill: Color { Color(hex: hex) }
    var hex: UInt32 { switch self { case .bus: 0x0a7a4b; case .rail: 0x1d5fc4; case .tram: 0xc4302b; case .other: 0x7a4fb5; case .walk: 0x5b7270 } }
    /// On the page.
    var text: Color { switch self { case .bus: .busText; case .rail: .railText; case .tram: .tramText; case .other: .otherText; case .walk: .walkText } }
}

/// Follows the phone until the rider taps Kibi. Choosing the phone's own look again follows the phone again.
enum Theme {
    private static let key = "kibi:theme"
    private static var scenes: [UIWindowScene] { UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene } }
    private static var phone: UIUserInterfaceStyle { scenes.first?.screen.traitCollection.userInterfaceStyle ?? .light }
    static func apply() {
        let kept = UserDefaults.standard.string(forKey: key)
        for w in scenes.flatMap(\.windows) { w.overrideUserInterfaceStyle = kept == "dark" ? .dark : kept == "light" ? .light : .unspecified }
    }
    static func change(from now: ColorScheme) {
        let next: UIUserInterfaceStyle = now == .dark ? .light : .dark
        if phone == next { UserDefaults.standard.removeObject(forKey: key) } else { UserDefaults.standard.set(next == .dark ? "dark" : "light", forKey: key) }
        for w in scenes.flatMap(\.windows) { UIView.transition(with: w, duration: UIAccessibility.isReduceMotionEnabled ? 0 : 0.25, options: .transitionCrossDissolve) { apply() } }
    }
}

/// Animates, unless the phone asks for reduced motion.
func animated(_ change: () -> Void) { withAnimation(UIAccessibility.isReduceMotionEnabled ? nil : .snappy(duration: 0.32), change) }

/// Sizes in units of 16 points, as in the web app. They grow with the rider's text size.
private struct RemFont: ViewModifier {
    @ScaledMetric var size: Double
    var weight: Font.Weight
    init(_ rem: Double, _ weight: Font.Weight) { _size = ScaledMetric(wrappedValue: rem * 16, relativeTo: .body); self.weight = weight }
    func body(content: Content) -> some View { content.font(.system(size: size, weight: weight)) }
}
extension View {
    func rem(_ size: Double, _ weight: Font.Weight = .regular) -> some View { modifier(RemFont(size, weight)) }
    func small(_ color: Color = .soft) -> some View { rem(0.92).foregroundStyle(color) }
    /// A card with the soft shadow of the app. In the dark an edge replaces the shadow.
    func card(_ radius: Double = 18, _ fill: Color = .card, floats: Bool = false) -> some View {
        background {
            RoundedRectangle(cornerRadius: radius).fill(fill).shadow(color: Color(hex: 0x12302f, floats ? 0.18 : 0.1), radius: floats ? 9 : 4, y: floats ? 4 : 2)
        }.overlay { RoundedRectangle(cornerRadius: radius).strokeBorder(Color.edge).allowsHitTesting(false) }
    }
}
