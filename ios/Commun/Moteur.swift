import Foundation
import JavaScriptCore

/// Exécute le moteur de suivi du site (src/widget/suivi.js) : une seule logique pour le site, l'app et le widget.
final class Moteur {
    struct Etape {
        /// trajet suivi, en JSON, tel que le site le lit et l'écrit
        var etat: String
        var vue: Vue
        /// arrêt dont les passages sont utiles maintenant
        var arret: String
    }
    private struct Sortie: Decodable {
        var vue: Vue
        var arret: String
    }

    private let js: JSContext

    init?() {
        guard let js = JSContext(), let url = Bundle.main.url(forResource: "suivi", withExtension: "js"),
            let source = try? String(contentsOf: url, encoding: .utf8)
        else { return nil }
        let nu = source.replacingOccurrences(of: #"(?m)^export "#, with: "", options: .regularExpression)
        js.evaluateScript(
            nu + """

                const __lire = (s) => (s ? JSON.parse(s) : null)
                function __etape(etat, now, pos, board) {
                  pos = __lire(pos); board = __lire(board)
                  const f = avancer(JSON.parse(etat), now, pos, board)
                  return [JSON.stringify(f), JSON.stringify({ vue: guider(f, now, pos, board), arret: arretUtile(f, now) })]
                }
                function __recaler(etat, trajets, now, enCours) {
                  return JSON.stringify(recaler(JSON.parse(etat), JSON.parse(trajets).trips || [], now, enCours))
                }
                """)
        guard js.exception == nil else { return nil }
        self.js = js
    }

    func etape(_ etat: String, a date: Date, position: String? = nil, tableau: String? = nil) -> Etape? {
        let r = js.objectForKeyedSubscript("__etape")?.call(withArguments: [etat, date.ms, position ?? "", tableau ?? ""])
        defer { js.exception = nil }
        guard js.exception == nil, let r, r.isArray, let f = r.atIndex(0)?.toString(), let s = r.atIndex(1)?.toString(),
            let sortie = try? JSONDecoder().decode(Sortie.self, from: Data(s.utf8))
        else { return nil }
        return Etape(etat: f, vue: sortie.vue, arret: sortie.arret)
    }

    func recaler(_ etat: String, trajets: String, a date: Date, enCours: Bool) -> String? {
        let r = js.objectForKeyedSubscript("__recaler")?.call(withArguments: [etat, trajets, date.ms, enCours])
        defer { js.exception = nil }
        guard js.exception == nil, let r, r.isString else { return nil }
        return r.toString()
    }
}

/// Le peu que l'app lit elle-même dans un trajet suivi.
struct Resume: Decodable {
    struct Lieu: Decodable {
        var id: String
        var name: String
    }
    struct Trajet: Decodable {
        var start: Double
        var end: Double
    }
    var trip: Trajet
    var to: Lieu
    var step: Int
    var aboard: Bool
    var at: Double

    init?(_ json: String) {
        guard let v = try? JSONDecoder().decode(Resume.self, from: Data(json.utf8)) else { return nil }
        self = v
    }
}
