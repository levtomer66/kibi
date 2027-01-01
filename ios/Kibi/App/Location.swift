import CoreLocation
import Observation

/// The rider's position, only while the app is open.
@Observable final class Location: NSObject, CLLocationManagerDelegate {
    private(set) var me: Point?
    private(set) var denied = false
    /// Every new position, while `follow` is on.
    @ObservationIgnored var onFix: ((Fix) -> Void)?
    /// Runs once, with the next position.
    @ObservationIgnored private var next: ((Point) -> Void)?
    @ObservationIgnored private let manager = CLLocationManager()

    override init() { super.init(); manager.delegate = self; manager.desiredAccuracy = kCLLocationAccuracyBest }

    func locate(_ then: ((Point) -> Void)? = nil) {
        if let then { next = then }
        switch manager.authorizationStatus {
        case .notDetermined: manager.requestWhenInUseAuthorization()
        case .denied, .restricted: denied = true
        default: if onFix == nil { manager.requestLocation() }
        }
    }
    func follow(_ each: ((Fix) -> Void)?) {
        onFix = each
        if each == nil { manager.stopUpdatingLocation() } else { manager.requestWhenInUseAuthorization(); manager.startUpdatingLocation() }
    }

    // The manager was made on the main thread, so it calls back there.
    nonisolated func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        let status = m.authorizationStatus
        MainActor.assumeIsolated {
            denied = status == .denied || status == .restricted
            if status == .authorizedWhenInUse || status == .authorizedAlways { if onFix == nil { manager.requestLocation() } else { manager.startUpdatingLocation() } }
        }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations all: [CLLocation]) {
        guard let l = all.last else { return }
        let fix = Fix(lat: l.coordinate.latitude, lon: l.coordinate.longitude, accuracy: l.horizontalAccuracy, speed: l.speed >= 0 ? l.speed : nil)
        MainActor.assumeIsolated {
            let here = Point(lat: fix.lat, lon: fix.lon)
            me = here; denied = false
            onFix?(fix)
            next?(here); next = nil
        }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {}
}
