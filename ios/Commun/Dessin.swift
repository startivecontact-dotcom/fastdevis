import ActivityKit
import SwiftUI

/// Trajet affiché en direct sur l'écran verrouillé et dans la Dynamic Island.
struct TrajetEnDirect: ActivityAttributes {
    typealias ContentState = Affichage
    var destination: String
}

struct Pastille: View {
    var badge: Badge
    var cote: CGFloat = 26

    var body: some View {
        Text(badge.label)
            .font(.system(size: cote * 0.6, weight: .bold))
            .lineLimit(1)
            .minimumScaleFactor(0.5)
            .foregroundStyle(Color(hex: badge.text))
            .padding(.horizontal, badge.rond ? 0 : cote * 0.2)
            .frame(minWidth: cote, minHeight: cote, maxHeight: cote)
            .background(Color(hex: badge.color), in: RoundedRectangle(cornerRadius: badge.rond ? cote / 2 : cote * 0.22))
            .fixedSize(horizontal: true, vertical: false)
            .accessibilityLabel(badge.nom)
    }
}

/// Compte à rebours tenu par iOS, seconde par seconde ; il s'arrête à zéro.
struct Rebours: View {
    var cible: Date
    var taille: CGFloat
    var couleur: Color = .jaune
    var alignement: TextAlignment = .leading

    var body: some View {
        Text(timerInterval: min(Date(), cible)...cible, countsDown: true)
            .font(.system(size: taille, weight: .bold))
            .monospacedDigit()
            .multilineTextAlignment(alignement)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .foregroundStyle(couleur)
    }
}

/// Bandeau blanc des écrans de quai.
struct Bandeau: View {
    var badge: Badge?
    var titre: String

    var body: some View {
        HStack(spacing: 8) {
            if let badge { Pastille(badge: badge) }
            // Une ligne si le nom tient, sinon deux plus petites : jamais de nom coupé.
            ViewThatFits(in: .horizontal) {
                Text(titre).font(.system(size: 18, weight: .bold)).lineLimit(1)
                Text(titre).font(.system(size: 14, weight: .bold)).lineLimit(2).minimumScaleFactor(0.75)
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(Color.encre)
        .padding(.horizontal, 14)
        .frame(height: 42)
        .background(.white)
    }
}

/// Le trajet en format large : widget moyen et écran verrouillé.
struct CarteTrajet: View {
    var a: Affichage
    var etroit = false

    var body: some View {
        VStack(spacing: 0) {
            Bandeau(badge: a.badge, titre: etroit ? a.titre.replacingOccurrences(of: #"^(vers|Descendre à) "#, with: "", options: .regularExpression) : a.titre)
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(a.haut).font(.system(size: 14, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
                    Spacer(minLength: 2)
                    if let cible = a.cible { Rebours(cible: cible, taille: 38) }
                    Spacer(minLength: 2)
                    if !a.bas.isEmpty { Text(a.bas).font(.system(size: 13, weight: .medium)).foregroundStyle(Color.brume).lineLimit(1).minimumScaleFactor(0.7) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if !etroit && !a.details.isEmpty {
                    VStack(alignment: .leading, spacing: 4) {
                        ForEach(a.details, id: \.self) { d in
                            VStack(alignment: .leading, spacing: 1) {
                                Text(d.nom).font(.system(size: 12, weight: .medium)).foregroundStyle(Color.brume)
                                HStack(spacing: 5) {
                                    if let b = d.badge { Pastille(badge: b, cote: 20) }
                                    Text(d.valeur).font(.system(size: 17, weight: .bold)).monospacedDigit()
                                }
                            }
                        }
                    }
                    .fixedSize()
                }
            }
            .foregroundStyle(.white)
            .padding(.horizontal, 14)
            .padding(.vertical, 10)
            .frame(maxHeight: .infinity)
        }
        .background(Color.quai)
        .environment(\.colorScheme, .dark)
    }
}
