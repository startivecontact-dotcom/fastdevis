import Foundation

/// Adresse du site : le seul endroit à changer si le nom de domaine change.
enum Site {
    static let url: URL = {
        #if DEBUG
            if let s = UserDefaults.standard.string(forKey: "site"), let u = URL(string: s) { return u }
        #endif
        return URL(string: "https://fastdevis.vercel.app")!
    }()

    static func lire(_ chemin: String, _ q: [String: String]) async throws -> String {
        var c = URLComponents(url: url.appending(path: chemin), resolvingAgainstBaseURL: false)!
        c.queryItems = q.map { URLQueryItem(name: $0.key, value: $0.value) }
        var r = URLRequest(url: c.url!)
        r.timeoutInterval = 12
        let (data, rep) = try await URLSession.shared.data(for: r)
        guard (rep as? HTTPURLResponse)?.statusCode == 200, let s = String(data: data, encoding: .utf8) else { throw URLError(.badServerResponse) }
        return s
    }
    static func passages(_ arret: String) async throws -> String { try await lire("api/passages", ["arret": arret]) }
    static func trajets(de: String, vers: String, quand: String?) async throws -> String {
        var q = ["de": de, "vers": vers]
        if let quand { q["quand"] = quand }
        return try await lire("api/trajets", q)
    }
}

/// Mémoire commune à l'application et au widget.
enum Magasin {
    private static let d = UserDefaults(suiteName: "group.fr.quaiapp.quai") ?? .standard

    static var suivi: String? {
        get { d.string(forKey: "suivi") }
        set { d.set(newValue, forKey: "suivi") }
    }
    static var panneaux: [Panneau] {
        get { d.data(forKey: "panneaux").flatMap { try? JSONDecoder().decode([Panneau].self, from: $0) } ?? [] }
        set { d.set(try? JSONEncoder().encode(newValue), forKey: "panneaux") }
    }
    /// Derniers horaires reçus, pour tenir quand le réseau manque.
    static func garder(_ json: String, arret: String) { d.set(json, forKey: "passages-\(arret)") }
    static func passages(_ arret: String) -> String? { d.string(forKey: "passages-\(arret)") }
}
