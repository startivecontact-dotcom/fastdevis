import XCTest

@testable import Quai

final class MoteurTests: XCTestCase {
    private let t0 = Date(timeIntervalSince1970: 1_798_041_600)
    private func ms(_ minutes: Double) -> Int { Int(t0.addingTimeInterval(minutes * 60).ms) }

    /// 5 min à pied, puis RER A de 6 à 16.
    private var trajet: String {
        """
        {"trip":{"start":\(ms(0)),"end":\(ms(16)),"legs":[
          {"from":"Maison","to":"Nation","start":\(ms(0)),"end":\(ms(5)),"pos":[48.8482,2.3959]},
          {"from":"Nation","to":"La Défense","start":\(ms(6)),"end":\(ms(16)),"pos":[48.8917,2.2387],
           "ride":{"line":{"id":"C01742","label":"A","mode":"rer","color":"#eb2132","text":"#fff"},"dest":"Saint-Germain-en-Laye","stop":"71673",
             "stops":[{"name":"Nation","at":\(ms(6)),"pos":[48.8482,2.3959]},{"name":"Auber","at":\(ms(11)),"pos":[48.8727,2.3299]},{"name":"La Défense","at":\(ms(16)),"pos":[48.8917,2.2387]}]}}]},
         "to":{"id":"71517","name":"La Défense"},"step":0,"aboard":false,"at":\(ms(0))}
        """
    }

    func testDeroulement() throws {
        let m = try XCTUnwrap(Moteur())
        let marche = try XCTUnwrap(m.etape(trajet, a: t0.addingTimeInterval(60)))
        XCTAssertEqual(marche.vue.phase, "marche")
        XCTAssertEqual(marche.arret, "71673")

        let tableau = #"{"stop":"71673","departures":[{"line":"C01742","dest":"Saint-Germain-en-Laye","at":\#(ms(8)),"platform":"2"}]}"#
        let position = #"{"lat":48.8482,"lon":2.3959,"accuracy":20,"at":\#(ms(5))}"#
        let quai = try XCTUnwrap(m.etape(marche.etat, a: t0.addingTimeInterval(300), position: position, tableau: tableau))
        let a = Affichage(quai.vue, vers: "La Défense", maintenant: t0.addingTimeInterval(300))
        XCTAssertEqual(a.titre, "vers St-Germain-en-Laye")
        XCTAssertEqual(a.haut, "Nation, voie 2")
        XCTAssertEqual(a.cible, t0.addingTimeInterval(480))

        let bord = try XCTUnwrap(m.etape(quai.etat, a: t0.addingTimeInterval(540)))
        XCTAssertEqual(bord.vue.phase, "bord")
        XCTAssertEqual(Affichage(bord.vue, vers: "La Défense", maintenant: t0).titre, "Descendre à La Défense")

        let fin = try XCTUnwrap(m.etape(bord.etat, a: t0.addingTimeInterval(1500)))
        XCTAssertTrue(Affichage(fin.vue, vers: "La Défense", maintenant: t0).fini)
    }

    func testGroupeDuProfil() {
        let profil = Data([0x30, 0x82, 0xFF]) + Data(#"<?xml version="1.0"?><plist version="1.0"><dict><key>Entitlements</key><dict><key>com.apple.security.application-groups</key><array><string>group.fr.quaiapp.quai.ABC123</string></array></dict></dict></plist>"#.utf8) + Data([0x00, 0xFE])
        XCTAssertEqual(Magasin.groupe(profil: profil), "group.fr.quaiapp.quai.ABC123")
        XCTAssertNil(Magasin.groupe(profil: Data("rien".utf8)))
    }

    func testEtatIllisible() throws {
        let m = try XCTUnwrap(Moteur())
        XCTAssertNil(m.etape("{abîmé", a: t0))
        XCTAssertNotNil(m.etape(trajet, a: t0), "le moteur reste utilisable après une erreur")
        XCTAssertNil(Resume("{}"))
    }
}
