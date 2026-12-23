import SwiftUI

/// Une ligne, avec ses couleurs officielles.
struct Badge: Codable, Hashable {
    var id: String
    var label: String
    var mode: String
    var color: String
    var text: String

    var rond: Bool { mode == "metro" || mode == "rer" }
    var enGare: Bool { ["rer", "train", "ter"].contains(mode) }
    var nom: String {
        let noms = ["metro": "Métro", "rer": "RER", "train": "Train", "tram": "Tram", "cable": "Câble", "bus": "Bus"]
        return noms[mode].map { "\($0) \(label)" } ?? label
    }
}

/// Un arrêt gardé dans l'application, proposé par le widget.
struct Panneau: Codable, Hashable, Identifiable {
    var arret: String
    var nom: String
    var ligne: Badge
    var ids: [String]
    var vers: [String]
    var id: String { "\(arret)-\(ligne.id)" }
}

/// Réponse de /api/passages.
struct Tableau: Codable {
    struct Passage: Codable, Hashable {
        var line: String
        var dest: String
        var at: Double
        var late: Int?
        var platform: String?
        var mission: String?
        var atStop: Bool?
        var cancelled: Bool?
        var date: Date { Date(ms: at) }
    }
    var stop: String
    var departures: [Passage]
}

/// Ce que rend `guider` (src/widget/suivi.js).
struct Vue: Codable {
    struct Prochain: Codable {
        var line: Badge
        var dest: String
        var arret: String
        var at: Double
        var voie: String?
        var quai: Bool
    }
    struct Bord: Codable {
        var ligne: Badge
        var dest: String
        var descendre: String
        var at: Double
        var reste: Int
        var suivant: String
    }
    struct Recalcul: Codable {
        var de: String
        var quand: String?
    }
    var phase: String
    var arrivee: Double
    var suite: [Double]
    var marche: Double?
    var avance: Double?
    var parti: Bool?
    var prochain: Prochain?
    var bord: Bord?
    var recalcul: Recalcul?
}

/// Le résumé affiché par le widget, l'écran verrouillé et la Dynamic Island.
struct Affichage: Codable, Hashable {
    struct Detail: Codable, Hashable {
        var nom: String
        var valeur: String
        var badge: Badge?
    }
    var badge: Badge?
    var titre: String
    var haut: String
    var cible: Date?
    var bas: String
    var details: [Detail]
    var fini = false

    init(badge: Badge? = nil, titre: String, haut: String, cible: Date? = nil, bas: String = "", details: [Detail] = [], fini: Bool = false) {
        self.badge = badge
        self.titre = titre
        self.haut = haut
        self.cible = cible
        self.bas = bas
        self.details = details
        self.fini = fini
    }

    init(_ vue: Vue, vers destination: String, maintenant: Date) {
        let arrivee = Detail(nom: "Arrivée", valeur: Date(ms: vue.arrivee).heure)
        if vue.phase == "arrive" {
            self.init(titre: "Vous êtes arrivé", haut: destination, fini: true)
        } else if vue.phase == "bord", let b = vue.bord {
            self.init(
                badge: b.ligne, titre: "Descendre à \(b.descendre)",
                haut: b.reste > 1 ? "dans \(b.reste) arrêts" : "au prochain arrêt",
                cible: Date(ms: b.at), bas: "vers \(Date(ms: b.at).heure)",
                details: (vue.prochain.map { [Detail(nom: "Ensuite", valeur: Date(ms: $0.at).heure, badge: $0.line)] } ?? []) + [arrivee])
        } else if let p = vue.prochain {
            let avance = vue.avance ?? 0
            var details = [arrivee]
            if vue.phase == "marche" {
                let partir = vue.parti == false && avance > 60_000
                let pied = max(1, Int(((vue.marche ?? 0) / 60_000).rounded()))
                details.insert(
                    partir
                        ? Detail(nom: "Partez à", valeur: maintenant.addingTimeInterval(avance / 1000).heure)
                        : Detail(nom: "À pied", valeur: "\(pied) min"), at: 0)
            }
            self.init(
                badge: p.line, titre: "vers \(p.dest.court)",
                haut: p.voie.map { "\(p.arret), voie \($0)" } ?? p.arret,
                cible: Date(ms: p.at),
                bas: ([p.at] + vue.suite.filter { $0 > p.at }.prefix(2)).map { Date(ms: $0).heure }.joined(separator: "  "),
                details: details)
        } else {
            self.init(titre: destination, haut: "à pied", cible: Date(ms: vue.arrivee), details: [arrivee])
        }
    }
}

extension Date {
    init(ms: Double) { self.init(timeIntervalSince1970: ms / 1000) }
    var ms: Double { (timeIntervalSince1970 * 1000).rounded() }
    private static let horloge: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "fr_FR")
        f.timeZone = TimeZone(identifier: "Europe/Paris")
        f.dateFormat = "HH:mm"
        return f
    }()
    var heure: String { Date.horloge.string(from: self) }
}

extension String {
    /// Destination telle qu'on l'écrit sur un écran de quai.
    var court: String {
        replacingOccurrences(of: #"\s*\([^)]*\)\s*$"#, with: "", options: .regularExpression)
            .replacingOccurrences(of: #"\bSaint(e?)-"#, with: "St$1-", options: .regularExpression)
    }
}

extension Color {
    init(hex: String) {
        let n = UInt32(hex.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16) ?? 0x53606E
        self.init(red: Double(n >> 16 & 255) / 255, green: Double(n >> 8 & 255) / 255, blue: Double(n & 255) / 255)
    }
    static let encre = Color(hex: "25303b")
    static let jaune = Color(hex: "ffd94a")
    static let brume = Color(hex: "b3c1ce")
    static let quai = Color(hex: "0a0a0a")
}
