import ActivityKit
import CoreLocation
import WidgetKit

/// Fait vivre le trajet suivi, même téléphone verrouillé : position, horaires, écran verrouillé et widget.
@MainActor
final class Suivi: NSObject, CLLocationManagerDelegate {
    static let commun = Suivi()

    /// Prévient le site quand le trajet a changé ici.
    var prevenir: (String?) -> Void = { _ in }
    var visible = true {
        didSet { if visible != oldValue { visible ? retour() : avancer() } }
    }

    private let gps = CLLocationManager()
    private let moteur = Moteur()
    private var activite: Activity<TrajetEnDirect>?
    private var affiche: Affichage?
    private var horloge: Timer?
    private var dernierPas = Date.distantPast
    private var tableau: (arret: String, json: String, a: Date)?
    private var lecture: Task<Void, Never>?
    private var calcul: Task<Void, Never>?
    private var attentes: [CheckedContinuation<CLLocation?, Never>] = []

    override private init() {
        super.init()
        gps.delegate = self
        gps.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        gps.activityType = .otherNavigation
        gps.pausesLocationUpdatesAutomatically = false
        activite = Activity<TrajetEnDirect>.activities.first
        if Magasin.suivi != nil { lancer() } else { terminer(garder: false) }
    }

    // MARK: ce que demande le site

    /// Trajet choisi, corrigé ou arrêté depuis le site.
    func recevoir(_ json: String?) {
        guard let json, Resume(json) != nil else { return terminer(garder: false) }
        Magasin.suivi = json
        affiche = nil
        if horloge == nil { lancer() } else { avancer() }
    }

    /// Position demandée par le site ; rien si elle est refusée ou introuvable.
    func position() async -> CLLocation? {
        if gps.authorizationStatus == .denied || gps.authorizationStatus == .restricted { return nil }
        if let l = gps.location, l.timestamp.timeIntervalSinceNow > -10 { return l }
        let l = await withCheckedContinuation { c in
            attentes.append(c)
            guard attentes.count == 1 else { return }
            if gps.authorizationStatus == .notDetermined { gps.requestWhenInUseAuthorization() } else { gps.requestLocation() }
        }
        return l
    }
    var positionRefusee: Bool { [.denied, .restricted].contains(gps.authorizationStatus) }

    // MARK: déroulement

    private func lancer() {
        horloge?.invalidate()
        horloge = Timer.scheduledTimer(withTimeInterval: 15, repeats: true) { _ in
            Task { @MainActor in Suivi.commun.avancer() }
        }
        avancer()
    }

    private func retour() {
        guard Magasin.suivi != nil else { return }
        avancer()
        prevenir(Magasin.suivi)
    }

    /// La position n'est lue en continu que pendant le trajet, à partir de vingt minutes avant le départ.
    private func reglerPosition(_ r: Resume) {
        let utile = Date(ms: r.trip.start).timeIntervalSinceNow < 1200
        guard utile, gps.authorizationStatus == .authorizedWhenInUse || gps.authorizationStatus == .authorizedAlways else { return }
        if !gps.allowsBackgroundLocationUpdates {
            gps.allowsBackgroundLocationUpdates = true
            gps.showsBackgroundLocationIndicator = true
            gps.startUpdatingLocation()
        }
    }

    private func avancer() {
        guard let etat = Magasin.suivi, let avant = Resume(etat), let moteur else { return }
        dernierPas = .now
        reglerPosition(avant)
        var pos: String?
        if let l = gps.location, l.horizontalAccuracy >= 0 {
            pos = #"{"lat":\#(l.coordinate.latitude),"lon":\#(l.coordinate.longitude),"accuracy":\#(l.horizontalAccuracy),"at":\#(l.timestamp.ms)}"#
        }
        guard let e = moteur.etape(etat, a: .now, position: pos, tableau: tableau?.json), let apres = Resume(e.etat) else { return }
        if e.etat != etat {
            Magasin.suivi = e.etat
            if apres.step != avant.step || apres.aboard != avant.aboard { prevenir(e.etat) }
        }
        montrer(Affichage(e.vue, vers: apres.to.name, maintenant: .now), changement: apres.step != avant.step || apres.aboard != avant.aboard)
        if e.vue.phase == "arrive" { return terminer(garder: true) }
        lire(e.arret)
        // Site visible : c'est lui qui recalcule. Sinon, on le fait ici.
        if let r = e.vue.recalcul, !visible { recalculer(r, vers: apres.to.id, enCours: apres.aboard && r.quand != nil) }
    }

    private func lire(_ arret: String) {
        if arret.isEmpty || lecture != nil { return }
        if let t = tableau, t.arret == arret, t.a.timeIntervalSinceNow > -40 { return }
        lecture = Task {
            defer { lecture = nil }
            guard let json = try? await Site.passages(arret) else { return }
            tableau = (arret, json, .now)
            avancer()
        }
    }

    private func recalculer(_ r: Vue.Recalcul, vers: String, enCours: Bool) {
        if calcul != nil { return }
        calcul = Task {
            defer { calcul = nil }
            let trajets = (try? await Site.trajets(de: r.de, vers: vers, quand: r.quand)) ?? "{}"
            guard let etat = Magasin.suivi, let resume = Resume(etat), let neuf = moteur?.recaler(etat, trajets: trajets, a: .now, enCours: enCours && resume.aboard) else { return }
            Magasin.suivi = neuf
            prevenir(neuf)
            avancer()
        }
    }

    private func montrer(_ a: Affichage, changement: Bool) {
        if a == affiche && !changement { return }
        let premier = affiche == nil
        affiche = a
        let contenu = ActivityContent(state: a, staleDate: .now.addingTimeInterval(240))
        if let activite {
            Task { await activite.update(contenu) }
        } else if visible, !a.fini, ActivityAuthorizationInfo().areActivitiesEnabled {
            activite = try? Activity.request(attributes: TrajetEnDirect(destination: a.titre), content: contenu)
        }
        if changement || premier { WidgetCenter.shared.reloadAllTimelines() }
    }

    private func terminer(garder: Bool) {
        horloge?.invalidate()
        horloge = nil
        if gps.allowsBackgroundLocationUpdates {
            gps.stopUpdatingLocation()
            gps.allowsBackgroundLocationUpdates = false
        }
        for a in Activity<TrajetEnDirect>.activities {
            let fin: ActivityUIDismissalPolicy = garder ? .after(.now.addingTimeInterval(600)) : .immediate
            Task { await a.end(affiche.map { ActivityContent(state: $0, staleDate: nil) }, dismissalPolicy: fin) }
        }
        activite = nil
        tableau = nil
        if !garder {
            let avait = Magasin.suivi != nil
            Magasin.suivi = nil
            affiche = nil
            if avait { WidgetCenter.shared.reloadAllTimelines() }
        }
    }

    // MARK: CLLocationManagerDelegate

    nonisolated func locationManager(_: CLLocationManager, didUpdateLocations l: [CLLocation]) {
        MainActor.assumeIsolated {
            repondre(l.last)
            if Magasin.suivi != nil, horloge != nil, dernierPas.timeIntervalSinceNow < -10 { avancer() }
        }
    }
    nonisolated func locationManager(_: CLLocationManager, didFailWithError _: Error) {
        MainActor.assumeIsolated { repondre(nil) }
    }
    nonisolated func locationManagerDidChangeAuthorization(_: CLLocationManager) {
        MainActor.assumeIsolated {
            switch gps.authorizationStatus {
            case .notDetermined: break
            case .denied, .restricted: repondre(nil)
            default:
                if !attentes.isEmpty { gps.requestLocation() }
                if Magasin.suivi != nil { avancer() }
            }
        }
    }
    private func repondre(_ l: CLLocation?) {
        let a = attentes
        attentes = []
        a.forEach { $0.resume(returning: l) }
    }
}
