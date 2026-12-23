import SwiftUI

@main
struct QuaiApp: App {
    @Environment(\.scenePhase) private var phase

    #if DEBUG
        /// Essais automatiques : trajet fourni au lancement (`-suivi <base64>`), ou galerie des widgets (`-galerie 1`).
        init() {
            if let s = UserDefaults.standard.string(forKey: "suivi64"), let d = Data(base64Encoded: s) { Magasin.suivi = String(data: d, encoding: .utf8) }
        }
        @ViewBuilder private var racine: some View {
            if UserDefaults.standard.bool(forKey: "galerie") { Galerie() } else { EcranSite() }
        }
    #else
        private var racine: some View { EcranSite() }
    #endif

    var body: some Scene {
        WindowGroup {
            racine
                .ignoresSafeArea()
                .onOpenURL { u in NotificationCenter.default.post(name: .ouvrir, object: u.query(percentEncoded: true)) }
                .onChange(of: phase) { _, p in Suivi.commun.visible = p == .active }
        }
    }
}
