// Draws the app icon: Kibi smiles in the light and is grumpy in the dark. Run ios/scripts/icon.sh after a change of Kibi.
import AppKit
import SwiftUI

@main @MainActor struct Icon {
    static func main() throws {
        let folder = URL(fileURLWithPath: CommandLine.arguments[1])
        for (name, dark, back) in [("light", false, 0x0b5c58), ("dark", true, 0x0c1a1b)] as [(String, Bool, UInt32)] {
            let r = ImageRenderer(content: ZStack { Color(hex: back); KibiDrawing(dark: dark).frame(width: 800).offset(y: 20) }.frame(width: 1024, height: 1024))
            r.isOpaque = true
            guard let image = r.cgImage, let png = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]) else { fatalError("no image") }
            try png.write(to: folder.appending(path: "\(name).png"))
        }
        try #"{"images":[{"filename":"light.png","idiom":"universal","platform":"ios","size":"1024x1024"},{"appearances":[{"appearance":"luminosity","value":"dark"}],"filename":"dark.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}"#
            .write(to: folder.appending(path: "Contents.json"), atomically: true, encoding: .utf8)
    }
}
extension Color { init(hex: UInt32, _ alpha: Double = 1) { self.init(.sRGB, red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255, opacity: alpha) } }
