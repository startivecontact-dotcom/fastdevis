import AppIntents
import SwiftUI
import WidgetKit

// ---------- choix de l'arrêt, dans « Modifier le widget » ----------
struct ArretGarde: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation { "Arrêt" }
    static var defaultQuery = ArretsGardes()
    var id: String
    var nom: String
    var ligne: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(nom)", subtitle: "\(ligne)") }
    init(_ p: Panneau) {
        id = p.id
        nom = p.nom
        ligne = p.ligne.nom
    }
}
struct ArretsGardes: EntityQuery {
    func entities(for ids: [String]) async throws -> [ArretGarde] { Magasin.panneaux.filter { ids.contains($0.id) }.map(ArretGarde.init) }
    func suggestedEntities() async throws -> [ArretGarde] { Magasin.panneaux.map(ArretGarde.init) }
    func defaultResult() async -> ArretGarde? { Magasin.panneaux.first.map(ArretGarde.init) }
}
struct Reglage: WidgetConfigurationIntent {
    static var title: LocalizedStringResource { "Prochains passages" }
    static var description: IntentDescription { "Votre arrêt, ou le trajet que vous suivez." }
    @Parameter(title: "Arrêt") var arret: ArretGarde?
}

// ---------- contenu ----------
struct Entree: TimelineEntry {
    enum Contenu {
        case trajet(Affichage)
        case arret(Panneau, [Tableau.Passage], message: String)
        case vide
    }
    var date: Date
    var contenu: Contenu
}

struct Fournisseur: AppIntentTimelineProvider {
    static let exemple = Panneau(
        arret: "71517", nom: "La Défense", ligne: Badge(id: "C01371", label: "1", mode: "metro", color: "#ffbe00", text: "#000000"), ids: ["C01371"],
        vers: ["Château de Vincennes"])

    func placeholder(in _: Context) -> Entree {
        let p = [2, 5, 9, 13].map { Tableau.Passage(line: "C01371", dest: "Château de Vincennes", at: Date().addingTimeInterval($0 * 60).ms) }
        return Entree(date: .now, contenu: .arret(Self.exemple, p, message: ""))
    }
    func snapshot(for r: Reglage, in contexte: Context) async -> Entree {
        if contexte.isPreview && Magasin.panneaux.isEmpty { return placeholder(in: contexte) }
        return await timeline(for: r, in: contexte).entries[0]
    }

    func timeline(for r: Reglage, in _: Context) async -> Timeline<Entree> {
        if let t = await trajet() { return t }
        guard let p = Magasin.panneaux.first(where: { $0.id == r.arret?.id }) ?? Magasin.panneaux.first else {
            return Timeline(entries: [Entree(date: .now, contenu: .vide)], policy: .after(.now.addingTimeInterval(3600)))
        }
        let (tableau, frais) = await passages(p.arret)
        let liste = (tableau?.departures ?? []).filter { p.ids.contains($0.line) && $0.cancelled != true && (p.vers.isEmpty || p.vers.contains($0.dest)) }
        // Une entrée à chaque départ : le passage suivant prend la place sans attendre une mise à jour.
        let maintenant = Date()
        let dates = [maintenant] + liste.map(\.date).filter { $0 > maintenant }.prefix(20)
        let entrees = dates.map { d in
            let reste = liste.filter { $0.date > d }
            return Entree(date: d, contenu: .arret(p, reste, message: reste.isEmpty ? (frais ? "Aucun passage annoncé" : "Horaires indisponibles") : ""))
        }
        return Timeline(entries: entrees, policy: .after(maintenant.addingTimeInterval(frais ? 600 : 300)))
    }

    private func passages(_ arret: String) async -> (Tableau?, Bool) {
        let recu = try? await Site.passages(arret)
        if let recu { Magasin.garder(recu, arret: arret) }
        return ((recu ?? Magasin.passages(arret)).flatMap { try? JSONDecoder().decode(Tableau.self, from: Data($0.utf8)) }, recu != nil)
    }

    /// Le trajet suivi, déroulé minute par minute selon l'heure ; l'app le corrige avec la position.
    private func trajet() async -> Timeline<Entree>? {
        guard let etat = Magasin.suivi, let resume = Resume(etat), let moteur = Moteur(), let debut = moteur.etape(etat, a: .now) else { return nil }
        let tableau = debut.arret.isEmpty ? nil : try? await Site.passages(debut.arret)
        var entrees: [Entree] = []
        var dernier: Affichage?
        var courant = etat
        let depart = Date()
        for minute in 0..<60 {
            let d = depart.addingTimeInterval(Double(minute) * 60)
            guard let e = moteur.etape(courant, a: d, tableau: tableau) else { break }
            courant = e.etat
            let a = Affichage(e.vue, vers: resume.to.name, maintenant: d)
            if a != dernier { entrees.append(Entree(date: d, contenu: .trajet(a))) }
            dernier = a
            if a.fini { break }
        }
        if entrees.isEmpty { return nil }
        if entrees.count == 1, dernier?.fini == true, Date(ms: resume.trip.end) < depart.addingTimeInterval(-600) { return nil }
        return Timeline(entries: entrees, policy: .after(depart.addingTimeInterval(300)))
    }
}

// ---------- affichage ----------
struct VueArret: View {
    var cadre: WidgetFamily
    var p: Panneau
    var liste: [Tableau.Passage]
    var message: String

    /// Une rangée par direction ; en gare, une rangée par train.
    private var rangees: [[Tableau.Passage]] {
        if p.ligne.enGare && p.vers.count != 1 { return liste.map { [$0] } }
        var ordre: [String] = []
        for d in liste where !ordre.contains(d.dest) { ordre.append(d.dest) }
        return ordre.map { dest in liste.filter { $0.dest == dest } }
    }

    var body: some View {
        let r = rangees
        VStack(spacing: 0) {
            if r.isEmpty {
                Bandeau(badge: p.ligne, titre: p.nom)
                Text(message).font(.system(size: 14, weight: .semibold)).foregroundStyle(Color.brume).padding(14).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            } else if cadre == .systemSmall {
                Bandeau(badge: p.ligne, titre: r[0][0].dest.court)
                VStack(alignment: .leading, spacing: 0) {
                    Text(p.nom).font(.system(size: 13, weight: .medium)).foregroundStyle(Color.brume).lineLimit(1)
                    Spacer(minLength: 0)
                    Rebours(cible: r[0][0].date, taille: 36)
                    Spacer(minLength: 0)
                    Text(heures(r[0])).font(.system(size: 13, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
                }
                .padding(.horizontal, 14).padding(.vertical, 10)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            } else if r.count == 1 && cadre == .systemMedium {
                Bandeau(badge: p.ligne, titre: r[0][0].dest.court)
                HStack(alignment: .top, spacing: 12) {
                    ForEach(Array(r[0].prefix(2).enumerated()), id: \.element) { i, d in
                        VStack(alignment: .leading, spacing: 0) {
                            Text(i == 0 ? "1er passage" : "2e passage").font(.system(size: 12, weight: .semibold))
                            Spacer(minLength: 0)
                            Rebours(cible: d.date, taille: 34)
                            Spacer(minLength: 0)
                            Text("à \(d.date.heure)").font(.system(size: 13, weight: .medium)).foregroundStyle(Color.brume)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    if r[0].count > 2 {
                        VStack(alignment: .leading, spacing: 0) {
                            Text("puis").font(.system(size: 12, weight: .semibold))
                            Spacer(minLength: 0)
                            ForEach(r[0].dropFirst(2).prefix(3), id: \.self) { Text($0.date.heure).font(.system(size: 14, weight: .semibold)).monospacedDigit().foregroundStyle(Color.jaune) }
                        }
                        .fixedSize(horizontal: true, vertical: false)
                    }
                }
                .padding(.horizontal, 14).padding(.vertical, 10)
                .frame(maxHeight: .infinity)
            } else {
                Bandeau(badge: p.ligne, titre: p.nom)
                VStack(spacing: 0) {
                    ForEach(r.prefix(cadre == .systemLarge ? 6 : 2), id: \.self) { passages in
                        HStack(spacing: 8) {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(passages[0].dest.court).font(.system(size: 15, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                                Text(details(passages)).font(.system(size: 12, weight: .medium)).foregroundStyle(Color.brume).lineLimit(1)
                            }
                            Spacer(minLength: 0)
                            Rebours(cible: passages[0].date, taille: 25, alignement: .trailing).frame(width: 92, alignment: .trailing)
                        }
                        .frame(maxHeight: .infinity)
                    }
                }
                .padding(.horizontal, 14).padding(.vertical, 4)
            }
        }
        .foregroundStyle(.white)
        .background(Color.quai)
    }
    private func heures(_ l: [Tableau.Passage]) -> String { l.prefix(3).map(\.date.heure).joined(separator: "  ") }
    private func details(_ l: [Tableau.Passage]) -> String {
        guard p.ligne.enGare else { return heures(l) }
        return [l[0].date.heure, l[0].mission, l[0].platform.map { "voie \($0)" }].compactMap { $0 }.joined(separator: "  ")
    }
}

/// Écran verrouillé, petits formats : iOS impose une seule couleur.
struct VueVerrou: View {
    var cadre: WidgetFamily
    var label: String
    var titre: String
    var bas: String
    var cible: Date?

    var body: some View {
        switch cadre {
        case .accessoryInline: Text([label, cible?.heure, titre].compactMap { $0 }.joined(separator: " "))
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 0) {
                    Text(label).font(.system(size: 17, weight: .bold))
                    if let cible { Text(cible.heure).font(.system(size: 13, weight: .semibold)).monospacedDigit() }
                }
            }
        default:
            VStack(alignment: .leading, spacing: 0) {
                Text([label, titre].filter { !$0.isEmpty }.joined(separator: "  ")).font(.system(size: 14, weight: .bold)).lineLimit(1)
                if let cible { Rebours(cible: cible, taille: 22, couleur: .primary) }
                Text(bas).font(.system(size: 12, weight: .medium)).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

struct VueEntree: View {
    @Environment(\.widgetFamily) private var famille
    var e: Entree
    /// format imposé, pour l'aperçu hors widget
    var force: WidgetFamily?
    private var cadre: WidgetFamily { force ?? famille }
    private var verrou: Bool { [.accessoryInline, .accessoryCircular, .accessoryRectangular].contains(cadre) }

    var body: some View {
        switch e.contenu {
        case let .trajet(a):
            if verrou {
                VueVerrou(cadre: cadre, label: a.badge?.label ?? "", titre: a.titre, bas: a.haut, cible: a.cible)
            } else {
                CarteTrajet(a: a, etroit: cadre == .systemSmall)
            }
        case let .arret(p, liste, message):
            if verrou {
                VueVerrou(
                    cadre: cadre, label: p.ligne.label, titre: liste.first?.dest.court ?? p.nom,
                    bas: liste.isEmpty ? message : liste.filter { $0.dest == liste[0].dest }.prefix(3).map(\.date.heure).joined(separator: "  "), cible: liste.first?.date)
            } else {
                VueArret(cadre: cadre, p: p, liste: liste, message: message)
            }
        case .vide:
            if verrou {
                VueVerrou(cadre: cadre, label: "Quai", titre: "", bas: "Gardez un arrêt", cible: nil)
            } else {
                VStack(spacing: 0) {
                    Bandeau(titre: "Où allez-vous ?")
                    Text("Gardez un arrêt dans l'application : il s'affichera ici.").font(.system(size: 14, weight: .semibold)).foregroundStyle(Color.brume)
                        .padding(14).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                }
            }
        }
    }
    var lien: URL {
        var c = URLComponents()
        c.scheme = "quai"
        c.host = "ouvrir"
        switch e.contenu {
        case .trajet: c.queryItems = [URLQueryItem(name: "suivi", value: "1")]
        case let .arret(p, _, _): c.queryItems = [URLQueryItem(name: "arret", value: p.arret), URLQueryItem(name: "ligne", value: p.ligne.id)]
        case .vide: c.queryItems = [URLQueryItem(name: "choisir", value: "arret")]
        }
        return c.url!
    }
}

struct QuaiWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "quai", intent: Reglage.self, provider: Fournisseur()) { e in
            let v = VueEntree(e: e)
            v.widgetURL(v.lien).containerBackground(Color.quai, for: .widget)
        }
        .configurationDisplayName("Quai")
        .description("Le temps d'attente à votre arrêt, ou votre trajet en cours.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular, .accessoryInline])
        .contentMarginsDisabled()
    }
}
