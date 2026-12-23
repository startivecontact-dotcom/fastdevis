#if DEBUG
    import SwiftUI
    import WidgetKit

    /// Tous les formats de widget côte à côte, pour les vérifier sans les poser un à un sur l'écran d'accueil.
    struct Galerie: View {
        private let rerA = Badge(id: "C01742", label: "A", mode: "rer", color: "#eb2132", text: "#ffffff")
        private let rerB = Badge(id: "C01743", label: "B", mode: "rer", color: "#5091cb", text: "#ffffff")
        private var gare: Panneau { Panneau(arret: "71673", nom: "Nation", ligne: rerA, ids: ["C01742"], vers: []) }
        private func dans(_ m: Double) -> Date { .now.addingTimeInterval(m * 60) }
        private var metro: [Tableau.Passage] { [2, 5, 9, 13, 17].map { .init(line: "C01371", dest: "Château de Vincennes", at: dans($0).ms) } }
        private var trains: [Tableau.Passage] {
            [("Saint-Germain-en-Laye", "ZUMO", "2", 1.0), ("Marne-la-Vallée Chessy", "QIKI", "1", 4), ("Cergy le Haut", "UZEL", "2", 8), ("Boissy-Saint-Léger", "NANI", "1", 11)].map {
                .init(line: "C01742", dest: $0.0, at: dans($0.3).ms, platform: $0.2, mission: $0.1)
            }
        }
        private var attente: Affichage {
            Affichage(
                badge: rerB, titre: "vers Orsay-Ville", haut: "Châtelet - Les Halles, voie 2", cible: dans(6), bas: "\(dans(6).heure)  \(dans(15).heure)",
                details: [.init(nom: "Partez à", valeur: dans(2).heure), .init(nom: "Arrivée", valeur: dans(41).heure)])
        }
        private var bord: Affichage {
            Affichage(
                badge: rerA, titre: "Descendre à Châtelet - Les Halles", haut: "dans 2 arrêts", cible: dans(4), bas: "vers \(dans(4).heure)",
                details: [.init(nom: "Ensuite", valeur: dans(9).heure, badge: rerB), .init(nom: "Arrivée", valeur: dans(41).heure)])
        }

        private func carre(_ c: Entree.Contenu, _ f: WidgetFamily) -> some View {
            let (l, h): (CGFloat, CGFloat) = switch f {
            case .systemSmall: (165, 165)
            case .accessoryRectangular: (165, 72)
            case .accessoryCircular: (72, 72)
            default: (350, 165)
            }
            return VueEntree(e: Entree(date: .now, contenu: c), force: f).frame(width: l, height: h)
                .background(l == 165 && h == 165 || l == 350 ? Color.quai : Color.black.opacity(0.35)).clipShape(RoundedRectangle(cornerRadius: h == 165 ? 24 : 12)).foregroundStyle(.white)
        }

        var body: some View {
            VStack(spacing: 8) {
                HStack {
                    carre(.arret(Fournisseur.exemple, metro, message: ""), .systemSmall)
                    carre(.trajet(bord), .systemSmall)
                }
                carre(.arret(gare, trains, message: ""), .systemMedium)
                carre(.trajet(attente), .systemMedium)
                carre(.trajet(bord), .systemMedium)
                HStack {
                    carre(.trajet(attente), .accessoryRectangular)
                    carre(.trajet(attente), .accessoryCircular)
                    carre(.arret(gare, trains, message: ""), .accessoryCircular)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity).background(Color(hex: "7f9db3"))
        }
    }
#endif
