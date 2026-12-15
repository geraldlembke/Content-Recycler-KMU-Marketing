// Baut die Seite aus den Angaben in inhalt.js auf. Hier ist nichts zu ändern.
(function () {
  var d = window.INHALT;
  var $ = function (id) { return document.getElementById(id); };
  function esc(t) {
    var e = document.createElement("div");
    e.textContent = t;
    return e.innerHTML;
  }
  function zeile(label, wert) {
    return "<p><strong>" + esc(label) + ":</strong> " + esc(wert) + "</p>";
  }

  document.title = d.firmenname;
  $("logo").textContent = d.firmenname;
  $("slogan").textContent = d.slogan;
  $("einleitung").textContent = d.einleitung;
  $("knopf").textContent = d.knopfText;
  $("fuss-name").textContent = "© " + new Date().getFullYear() + " " + d.firmenname;

  $("karten").innerHTML = d.leistungen.map(function (l) {
    return '<article class="karte"><h3>' + esc(l.titel) + "</h3><p>" + esc(l.text) + "</p></article>";
  }).join("");

  $("ueber-text").innerHTML = d.ueberUns.map(function (p) {
    return "<p>" + esc(p) + "</p>";
  }).join("");

  var k = d.kontakt;
  $("kontakt-text").innerHTML =
    "<p><strong>" + esc(d.firmenname) + "</strong><br>" + esc(k.ansprechperson) +
    "<br>" + esc(k.strasse) + "<br>" + esc(k.ort) + "</p>" +
    zeile("Telefon", k.telefon) + zeile("E-Mail", k.email) + zeile("Erreichbar", k.zeiten);

  var i = d.impressum;
  $("impressum-text").innerHTML =
    "<p>" + esc(d.firmenname) + " (" + esc(i.rechtsform) + ")<br>" + esc(k.strasse) + ", " + esc(k.ort) + "</p>" +
    zeile("Vertreten durch", i.vertretenDurch) + zeile("Register", i.register) +
    zeile("Umsatzsteuer-ID", i.umsatzsteuerId) + zeile("Verantwortlich für den Inhalt", i.verantwortlich);

  $("datenschutz-text").textContent = d.datenschutz;
})();
