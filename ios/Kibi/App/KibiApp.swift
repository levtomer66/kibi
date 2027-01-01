import SwiftUI

@main
struct KibiApp: App {
    @State private var model = AppModel()
    var body: some Scene {
        WindowGroup {
            // Unit tests run inside the app, and must not start the map or ask for the location.
            if ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] == nil {
                RootView().environment(model).environment(\.layoutDirection, .rightToLeft).environment(\.locale, Locale(identifier: "he_IL"))
            }
        }
    }
}
