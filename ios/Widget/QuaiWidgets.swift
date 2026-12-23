import ActivityKit
import SwiftUI
import WidgetKit

@main
struct QuaiWidgets: WidgetBundle {
    var body: some Widget {
        QuaiWidget()
        TrajetVerrouille()
    }
}

struct TrajetVerrouille: Widget {
    private let lien = URL(string: "quai://ouvrir?suivi=1")!

    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TrajetEnDirect.self) { c in
            CarteTrajet(a: c.state)
                .frame(height: 150)
                .overlay(alignment: .bottomTrailing) {
                    if c.isStale { Text("Ouvrez Quai pour actualiser").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.jaune).padding(10) }
                }
                .activityBackgroundTint(.quai)
                .widgetURL(lien)
        } dynamicIsland: { c in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    if let b = c.state.badge { Pastille(badge: b, cote: 34).padding(.leading, 4) }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if let cible = c.state.cible { Rebours(cible: cible, taille: 28, alignement: .trailing).frame(width: 96, alignment: .trailing) }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack(alignment: .firstTextBaseline) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(c.state.titre).font(.system(size: 17, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                            Text(c.state.haut).font(.system(size: 14, weight: .medium)).foregroundStyle(Color.brume).lineLimit(1)
                        }
                        Spacer()
                        if let d = c.state.details.last { Text("\(d.nom) \(d.valeur)").font(.system(size: 14, weight: .semibold)) }
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                if let b = c.state.badge { Pastille(badge: b, cote: 22) } else { Image(systemName: "figure.walk") }
            } compactTrailing: {
                if let cible = c.state.cible { Rebours(cible: cible, taille: 15, alignement: .trailing).frame(width: 46) }
            } minimal: {
                if let b = c.state.badge { Pastille(badge: b, cote: 20) } else { Image(systemName: "figure.walk") }
            }
            .widgetURL(lien)
        }
    }
}
