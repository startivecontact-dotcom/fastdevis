import SwiftUI
import WebKit
import WidgetKit

/// Les écrans de Quai, ceux du site, reliés aux fonctions du téléphone.
struct EcranSite: View {
    @State private var panne = false
    @State private var essai = 0

    var body: some View {
        ZStack {
            Color("Fond").ignoresSafeArea()
            VueSite(panne: $panne, essai: essai).ignoresSafeArea().opacity(panne ? 0 : 1)
            if panne {
                VStack(spacing: 16) {
                    Text("Pas de connexion").font(.title2.bold())
                    Text("Quai a besoin du réseau pour lire les horaires.").multilineTextAlignment(.center)
                    Button("Réessayer") {
                        panne = false
                        essai += 1
                    }
                    .buttonStyle(.borderedProminent).controlSize(.large)
                }
                .padding(24)
            }
        }
    }
}

struct VueSite: UIViewRepresentable {
    @Binding var panne: Bool
    var essai: Int

    func makeCoordinator() -> Pont { Pont { panne = $0 } }

    func makeUIView(context: Context) -> WKWebView {
        let c = WKWebViewConfiguration()
        c.userContentController.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "quai")
        let vue = WKWebView(frame: .zero, configuration: c)
        vue.navigationDelegate = context.coordinator
        vue.uiDelegate = context.coordinator
        vue.allowsBackForwardNavigationGestures = true
        vue.scrollView.contentInsetAdjustmentBehavior = .never
        vue.isOpaque = false
        vue.backgroundColor = UIColor(named: "Fond")
        #if DEBUG
            vue.isInspectable = true
        #endif
        context.coordinator.attacher(vue)
        return vue
    }

    func updateUIView(_ vue: WKWebView, context: Context) {
        context.coordinator.essayer(essai)
    }
}

@MainActor
final class Pont: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    private weak var vue: WKWebView?
    private let signaler: (Bool) -> Void
    private var essai = 0

    init(signaler: @escaping (Bool) -> Void) { self.signaler = signaler }

    func attacher(_ v: WKWebView) {
        vue = v
        Suivi.commun.prevenir = { [weak self] json in self?.envoyer(json) }
        NotificationCenter.default.addObserver(forName: .ouvrir, object: nil, queue: .main) { [weak self] n in
            let q = n.object as? String
            MainActor.assumeIsolated { self?.charger(q) }
        }
        #if DEBUG
            charger(UserDefaults.standard.string(forKey: "page"))
        #else
            charger(nil)
        #endif
    }
    func essayer(_ n: Int) {
        guard n != essai else { return }
        essai = n
        charger(nil)
    }
    private func charger(_ requete: String?) {
        guard let vue else { return }
        preparer(vue)
        var c = URLComponents(url: Site.url, resolvingAgainstBaseURL: false)!
        c.path = "/"
        c.percentEncodedQuery = requete
        vue.load(URLRequest(url: c.url!))
    }

    /// Avant chaque chargement : le trajet en cours, et la position du téléphone à la place de celle du navigateur.
    private func preparer(_ vue: WKWebView) {
        let u = vue.configuration.userContentController
        u.removeAllUserScripts()
        u.addUserScript(
            WKUserScript(
                source: """
                    window.__quaiSuivi = \(Self.js(Magasin.suivi));
                    if (navigator.geolocation) navigator.geolocation.getCurrentPosition = (ok, non) => {
                      window.webkit.messageHandlers.quai.postMessage({ type: 'position', data: null }).then(
                        (p) => ok({ coords: { latitude: p[0], longitude: p[1], accuracy: p[2] }, timestamp: Date.now() }),
                        (e) => non && non({ code: String(e.message || e).includes('refus') ? 1 : 2 }),
                      );
                    };
                    """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    private func envoyer(_ json: String?) { vue?.evaluateJavaScript("window.__quaiRecevoir && window.__quaiRecevoir(\(Self.js(json)))") }
    /// Texte Swift vers littéral JavaScript sûr.
    private static func js(_ s: String?) -> String {
        guard let s, let d = try? JSONEncoder().encode([s]), let t = String(data: d, encoding: .utf8) else { return "null" }
        return "\(t)[0]"
    }

    func userContentController(_: WKUserContentController, didReceive m: WKScriptMessage) async -> (Any?, String?) {
        // Seul notre site peut parler à l'application.
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == Site.url.host(), let corps = m.body as? [String: Any], let type = corps["type"] as? String else {
            return (nil, "invalide")
        }
        let data = corps["data"] as? String
        switch type {
        case "suivi":
            Suivi.commun.recevoir(data)
        case "panneaux":
            guard let data, let liste = try? JSONDecoder().decode([Panneau].self, from: Data(data.utf8)) else { return (nil, "invalide") }
            if liste != Magasin.panneaux {
                Magasin.panneaux = liste
                WidgetCenter.shared.reloadAllTimelines()
            }
        case "position":
            guard let l = await Suivi.commun.position() else { return (nil, Suivi.commun.positionRefusee ? "refus" : "position") }
            return ([l.coordinate.latitude, l.coordinate.longitude, l.horizontalAccuracy], nil)
        default: return (nil, "inconnu")
        }
        return (true, nil)
    }

    // MARK: navigation

    func webView(_: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let u = a.request.url, a.targetFrame?.isMainFrame != false else { return .allow }
        if u.host() == Site.url.host() || u.scheme == "about" { return .allow }
        await UIApplication.shared.open(u)
        return .cancel
    }
    func webView(_: WKWebView, createWebViewWith _: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures _: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url { UIApplication.shared.open(u) }
        return nil
    }
    func webView(_: WKWebView, didFinish _: WKNavigation!) { signaler(false) }
    func webView(_: WKWebView, didFailProvisionalNavigation _: WKNavigation!, withError e: Error) {
        if (e as NSError).code != NSURLErrorCancelled { signaler(true) }
    }
    func webViewWebContentProcessDidTerminate(_ v: WKWebView) { charger(v.url?.query(percentEncoded: true)) }
}

extension Notification.Name { static let ouvrir = Notification.Name("quai.ouvrir") }
