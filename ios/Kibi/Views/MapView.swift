@preconcurrency import MapLibre
import SwiftUI

/// The map with stops, buses, the rider and the chosen trip. MapLibre with OpenFreeMap, as in the web app.
struct MapView: UIViewRepresentable {
    @Environment(AppModel.self) private var model
    @Environment(\.colorScheme) private var scheme
    /// Height of the screen, to keep what matters above the panel.
    let height: Double

    func makeCoordinator() -> Coordinator { Coordinator(model) }
    func makeUIView(context: Context) -> MLNMapView {
        let m = SpokenMap(frame: .zero, styleJSON: MapStyle.plain(dark: scheme == .dark))
        m.automaticallyAdjustsContentInset = false
        m.contentInset = UIEdgeInsets(top: 0, left: 0, bottom: height * 0.36, right: 0)
        m.minimumZoomLevel = 6
        // The app shows the credits itself, where the panel cannot cover them.
        m.logoView.isHidden = true; m.attributionButton.isHidden = true; m.compassView.isHidden = true
        m.allowsRotating = false; m.allowsTilting = false
        m.accessibilityLabel = "מפה"; m.accessibilityIdentifier = "map"
        m.setCenter(CLLocationCoordinate2D(latitude: 32.0753, longitude: 34.7818), zoomLevel: 14.5, animated: false)
        m.delegate = context.coordinator
        let tap = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.tapped))
        for g in m.gestureRecognizers ?? [] { if let g = g as? UITapGestureRecognizer, g.numberOfTapsRequired == 2 { tap.require(toFail: g) } }
        tap.delegate = context.coordinator
        m.addGestureRecognizer(tap)
        context.coordinator.map = m
        return m
    }
    func updateUIView(_ m: MLNMapView, context: Context) {
        let c = context.coordinator
        c.height = height
        c.theme(dark: scheme == .dark, online: model.online)
        c.showMe(model.location.me)
        c.showBuses(Array(model.vehicles.prefix(200)))
        let trip = model.screen == .trip ? model.trip : nil
        c.showStops(trip == nil ? model.stops : [], model.stop)
        c.showTrip(trip)
        c.move(to: model.focus)
        c.fitLine(model.screen == .stop ? model.line?.ref : nil, model.vehicles, model.stop)
    }

    final class Coordinator: NSObject, MLNMapViewDelegate, UIGestureRecognizerDelegate {
        let model: AppModel
        weak var map: MLNMapView?
        var height = 800.0
        private var dark: Bool?, loaded = false, loading: Task<Void, Never>?
        private var buses: [String: BusPoint] = [:], rider: MLNPointAnnotation?
        private var stops: [Stop] = [], active: Stop?, trip: Trip?, focus: AppModel.Focus?, fitted: String?
        private var still: Bool { UIAccessibility.isReduceMotionEnabled }
        init(_ model: AppModel) { self.model = model }

        // MARK: Style

        func theme(dark: Bool, online: Bool) {
            if dark == self.dark, loaded || !online || loading != nil { return }
            if dark != self.dark, self.dark != nil { map?.styleJSON = MapStyle.plain(dark: dark) }
            self.dark = dark; loaded = false
            loading?.cancel()
            loading = Task {
                let style = await MapStyle.load(dark: dark)
                if Task.isCancelled { return }
                if let style { map?.styleJSON = style; loaded = true }
                loading = nil
            }
        }
        /// A new style replaces everything on the map, so our own layers go in again.
        func mapView(_ m: MLNMapView, didFinishLoading style: MLNStyle) {
            let route = MLNShapeSource(identifier: "route", shape: nil), points = MLNShapeSource(identifier: "stops", shape: nil)
            style.addSource(route); style.addSource(points)
            func line(_ id: String, _ width: Double, _ color: NSExpression, _ filter: NSPredicate? = nil, dash: [Double]? = nil) {
                let l = MLNLineStyleLayer(identifier: id, source: route)
                l.lineCap = NSExpression(forConstantValue: "round"); l.lineJoin = NSExpression(forConstantValue: "round")
                l.lineWidth = NSExpression(forConstantValue: width); l.lineColor = color; l.predicate = filter
                if let dash { l.lineDashPattern = NSExpression(forConstantValue: dash) }
                style.addLayer(l)
            }
            let own = NSExpression(forKeyPath: "color")
            line("route-case", 9, NSExpression(forConstantValue: UIColor.white))
            line("route-ride", 5, own, NSPredicate(format: "walk == NO"))
            line("route-walk", 4, own, NSPredicate(format: "walk == YES"), dash: [0.1, 2])
            let c = MLNCircleStyleLayer(identifier: "stops", source: points)
            c.circleRadius = NSExpression(format: "TERNARY(active == YES, 10, 6)")
            c.circleColor = NSExpression(format: "TERNARY(active == YES, %@, %@)", UIColor(Color(hex: 0xff6a45)), UIColor.white)
            c.circleStrokeColor = NSExpression(forConstantValue: UIColor(Color(hex: 0x12302f))); c.circleStrokeWidth = NSExpression(forConstantValue: 2.5)
            style.addLayer(c)
            drawStops(); drawTrip()
        }
        private func source(_ id: String) -> MLNShapeSource? { map?.style?.source(withIdentifier: id) as? MLNShapeSource }

        // MARK: What is on the map

        func showStops(_ new: [Stop], _ chosen: Stop?) {
            if new == stops, chosen == active { return }
            stops = new; active = chosen; drawStops()
        }
        private func drawStops() {
            let all = active.map { a in stops.contains { $0.id == a.id } ? stops : stops + [a] } ?? stops
            source("stops")?.shape = MLNShapeCollectionFeature(shapes: all.map { s in
                let f = MLNPointFeature()
                f.coordinate = s.place; f.attributes = ["active": s.id == active?.id]
                return f
            })
        }
        func showTrip(_ new: Trip?) {
            if new == trip { return }
            trip = new; drawTrip()
            if let new { fit(new.legs.flatMap(\.path).map { CLLocationCoordinate2D(latitude: $0[1], longitude: $0[0]) }, top: 120) }
        }
        private func drawTrip() {
            source("route")?.shape = MLNShapeCollectionFeature(shapes: (trip?.legs ?? []).filter { $0.path.count > 1 }.map { l in
                var points = l.path.map { CLLocationCoordinate2D(latitude: $0[1], longitude: $0[0]) }
                let f = MLNPolylineFeature(coordinates: &points, count: UInt(points.count))
                f.attributes = ["walk": l.isWalk, "color": String(format: "#%06x", kind(l.mode).hex)]
                return f
            })
        }
        func showMe(_ p: Point?) {
            guard let p, let map else { return }
            if let rider { rider.coordinate = p.place; return }
            let a = MLNPointAnnotation()
            a.coordinate = p.place; a.title = here
            rider = a; map.addAnnotation(a)
        }
        func showBuses(_ new: [Vehicle]) {
            guard let map else { return }
            let ids = Set(new.map(\.id)), gone = buses.values.filter { !ids.contains($0.bus.id) }
            if !gone.isEmpty { map.removeAnnotations(gone); for g in gone { buses[g.bus.id] = nil } }
            var added: [BusPoint] = []
            for v in new {
                if let old = buses[v.id] {
                    if old.bus == v { continue }
                    old.set(v); (map.view(for: old) as? BusView)?.show(v)
                } else { let b = BusPoint(); b.set(v); buses[v.id] = b; added.append(b) }
            }
            if !added.isEmpty { map.addAnnotations(added) }
            (map as? SpokenMap)?.count = new.count
        }
        func mapView(_ m: MLNMapView, viewFor annotation: MLNAnnotation) -> MLNAnnotationView? {
            if let b = annotation as? BusPoint {
                let v = m.dequeueReusableAnnotationView(withIdentifier: "bus") as? BusView ?? BusView(reuseIdentifier: "bus")
                v.show(b.bus)
                return v
            }
            return annotation === rider ? RiderView(reuseIdentifier: "me") : nil
        }

        // MARK: Moving

        func move(to new: AppModel.Focus?) {
            guard let new, new != focus else { return }
            focus = new
            map?.setCenter(new.at.place, zoomLevel: new.zoom, animated: !still)
        }
        /// When the rider picks a line, zooms out once so that its buses are in view.
        func fitLine(_ ref: String?, _ vehicles: [Vehicle], _ stop: Stop?) {
            guard let ref else { fitted = nil; return }
            if fitted == ref || vehicles.isEmpty || vehicles.contains(where: { $0.lineRef != ref }) { return }
            fitted = ref
            fit(vehicles.map(\.place) + (stop.map { [$0.place] } ?? []), top: 190)
        }
        private func fit(_ points: [CLLocationCoordinate2D], top: Double) {
            guard let map, let first = points.first else { return }
            var b = MLNCoordinateBounds(sw: first, ne: first)
            for p in points {
                b.sw.latitude = min(b.sw.latitude, p.latitude); b.sw.longitude = min(b.sw.longitude, p.longitude)
                b.ne.latitude = max(b.ne.latitude, p.latitude); b.ne.longitude = max(b.ne.longitude, p.longitude)
            }
            // One point has no size, and would zoom in without end.
            let least = 0.004
            if b.ne.latitude - b.sw.latitude < least { b.ne.latitude += least / 2; b.sw.latitude -= least / 2 }
            if b.ne.longitude - b.sw.longitude < least { b.ne.longitude += least / 2; b.sw.longitude -= least / 2 }
            map.setVisibleCoordinateBounds(b, edgePadding: UIEdgeInsets(top: top, left: 40, bottom: height * (0.6 - 0.36), right: 40), animated: !still, completionHandler: nil)
        }
        func mapView(_ m: MLNMapView, regionDidChangeAnimated animated: Bool) { report(m) }
        func mapViewDidFinishLoadingMap(_ m: MLNMapView) { report(m) }
        private func report(_ m: MLNMapView) {
            guard m.bounds.width > 0 else { return }
            let b = m.convert(m.bounds, toCoordinateBoundsFrom: m), c = m.centerCoordinate
            let area = AppModel.Area(box: Box(south: b.sw.latitude, west: b.sw.longitude, north: b.ne.latitude, east: b.ne.longitude), zoom: m.zoomLevel, center: Point(lat: c.latitude, lon: c.longitude))
            // Not while SwiftUI is updating this view.
            Task { if model.area != area { model.area = area } }
        }

        // MARK: Touch

        @objc func tapped(_ g: UITapGestureRecognizer) {
            guard let map else { return }
            let at = g.location(in: map)
            func far(_ p: CLLocationCoordinate2D) -> Double { let x = map.convert(p, toPointTo: map); return hypot(x.x - at.x, x.y - at.y) }
            // Half of a 44 point target. Buses are drawn above stops.
            if let b = buses.values.map({ ($0.bus, far($0.coordinate)) }).filter({ $0.1 < 22 }).min(by: { $0.1 < $1.1 }) { animated { model.bus = b.0 }; return }
            if let s = stops.map({ ($0, far($0.place)) }).filter({ $0.1 < 24 }).min(by: { $0.1 < $1.1 }) { model.open(s.0) }
        }
        func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }
        /// VoiceOver comes this way.
        func mapView(_ m: MLNMapView, didSelect annotation: MLNAnnotation) {
            m.deselectAnnotation(annotation, animated: false)
            if let b = annotation as? BusPoint { animated { model.bus = b.bus } }
        }
    }
}

nonisolated extension Located { var place: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: lat, longitude: lon) } }

private nonisolated final class BusPoint: MLNPointAnnotation {
    private(set) var bus: Vehicle!
    func set(_ v: Vehicle) { bus = v; coordinate = v.place; title = v.line.isEmpty ? kind(v.mode).name : "\(kind(v.mode).name) קו \(v.line)" }
}

/// The number of the line, with an arrow in the direction of the ride.
private final class BusView: MLNAnnotationView {
    private let label = UILabel(), arrow = CAShapeLayer(), turn = CALayer()
    override init(reuseIdentifier: String?) {
        super.init(reuseIdentifier: reuseIdentifier)
        frame = CGRect(x: 0, y: 0, width: 44, height: 44)
        let p = UIBezierPath()
        p.move(to: CGPoint(x: 22, y: 0)); p.addLine(to: CGPoint(x: 28, y: 9)); p.addLine(to: CGPoint(x: 16, y: 9)); p.close()
        arrow.path = p.cgPath
        turn.frame = bounds; turn.addSublayer(arrow); layer.addSublayer(turn)
        label.font = .systemFont(ofSize: 13, weight: .semibold); label.textColor = .white; label.textAlignment = .center
        label.layer.cornerRadius = 7; label.layer.borderWidth = 2; label.layer.borderColor = UIColor.white.cgColor; label.layer.masksToBounds = true
        addSubview(label)
    }
    required init?(coder: NSCoder) { nil }
    func show(_ v: Vehicle) {
        let k = kind(v.mode)
        label.text = v.line.isEmpty ? (k == .bus ? "•" : k.name) : v.line
        // Positions normally arrive about 8 minutes late. Grey means later than that.
        label.backgroundColor = UIColor(Date.now.timeIntervalSince(v.recordedAt) > 600 ? Kind.walk.fill : k.fill)
        let size = CGSize(width: max(28, label.intrinsicContentSize.width + 14), height: 22)
        label.frame = CGRect(x: 22 - size.width / 2, y: 11, width: size.width, height: size.height)
        CATransaction.begin(); CATransaction.setDisableActions(true)
        arrow.fillColor = UIColor(.ink).resolvedColor(with: traitCollection).cgColor
        arrow.isHidden = v.bearing == nil
        turn.setAffineTransform(CGAffineTransform(rotationAngle: (v.bearing ?? 0) * .pi / 180))
        CATransaction.commit()
    }
}

private final class RiderView: MLNAnnotationView {
    override init(reuseIdentifier: String?) {
        super.init(reuseIdentifier: reuseIdentifier)
        frame = CGRect(x: 0, y: 0, width: 32, height: 32)
        layer.cornerRadius = 16; backgroundColor = UIColor(Color(hex: 0x1d5fc4, 0.22))
        let dot = CALayer()
        dot.frame = CGRect(x: 6, y: 6, width: 20, height: 20); dot.cornerRadius = 10; dot.borderWidth = 3
        dot.borderColor = UIColor.white.cgColor; dot.backgroundColor = UIColor(Kind.rail.fill).cgColor
        layer.addSublayer(dot)
        isUserInteractionEnabled = false
    }
    required init?(coder: NSCoder) { nil }
}

/// MapLibre reads out the zoom level. The number of buses says more.
private final class SpokenMap: MLNMapView {
    var count = 0
    override var accessibilityValue: String? { get { "\(count) כלי רכב" } set {} }
}
