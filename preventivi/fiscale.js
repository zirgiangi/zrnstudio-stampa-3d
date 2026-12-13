/* ZRNSTUDIO · Gestionale — controlli dei dati fiscali, calcoli dei documenti
   e file XML della fattura elettronica (FatturaPA, formato FPR12).
   Non sostituisce il commercialista: i dati vanno sempre ricontrollati. */
(function () {
  "use strict";
  const r2 = (v) => Math.round((+v || 0) * 100) / 100;
  const f2 = (v) => r2(v).toFixed(2);
  const BOLLO_SOGLIA = 77.47, BOLLO = 2;

  // Partita IVA italiana: 11 cifre con cifra di controllo
  function pivaOk(p) {
    p = String(p || "").replace(/\s/g, "");
    if (!/^\d{11}$/.test(p)) return false;
    let s = 0;
    for (let i = 0; i < 11; i++) { let c = +p[i]; if (i % 2 === 1) { c *= 2; if (c > 9) c -= 9; } s += c; }
    return s % 10 === 0;
  }
  // Codice fiscale persona fisica: 16 caratteri con carattere di controllo
  function cfOk(cf) {
    cf = String(cf || "").toUpperCase().replace(/\s/g, "");
    if (/^\d{11}$/.test(cf)) return pivaOk(cf); // CF numerico di società/enti
    if (!/^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-EHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/.test(cf)) return false;
    const odd = { 0: 1, 1: 0, 2: 5, 3: 7, 4: 9, 5: 13, 6: 15, 7: 17, 8: 19, 9: 21, A: 1, B: 0, C: 5, D: 7, E: 9, F: 13, G: 15, H: 17, I: 19, J: 21, K: 2, L: 4, M: 18, N: 20, O: 11, P: 3, Q: 6, R: 8, S: 12, T: 14, U: 16, V: 10, W: 22, X: 25, Y: 24, Z: 23 };
    let s = 0;
    for (let i = 0; i < 15; i++) {
      const ch = cf[i];
      if (i % 2 === 0) s += odd[ch];
      else s += /\d/.test(ch) ? +ch : ch.charCodeAt(0) - 65;
    }
    return String.fromCharCode(65 + (s % 26)) === cf[15];
  }

  /* Calcolo di un documento.
     Ricevuta (prestazione occasionale): niente IVA; ritenuta 20% se il cliente è sostituto d'imposta;
     bollo 2 € se l'importo supera 77,47 €, eventualmente riaddebitato.
     Fattura forfettario (RF19): niente IVA (N2.2), bollo virtuale 2 € oltre 77,47 €, niente ritenuta.
     Fattura ordinaria (RF01): IVA 22%, ritenuta 20% facoltativa (lavoro autonomo verso sostituti). */
  function calc(d, profile) {
    const lines = (d.lines || []).map((l) => ({ ...l, tot: r2((+l.qty || 1) * (+l.price || 0)) }));
    const imponibile = r2(lines.reduce((a, l) => a + l.tot, 0));
    const regime = profile.regime || "RF19";
    const isFatt = d.kind === "fattura";
    const conIva = isFatt && regime === "RF01";
    const iva = conIva ? r2(imponibile * 0.22) : 0;
    const bolloDovuto = !conIva && imponibile > BOLLO_SOGLIA;
    const bollo = d.bollo ? BOLLO : 0;
    const bolloAdd = d.bollo && d.bolloAdd ? BOLLO : 0;
    const ritenutaAmm = (d.kind === "ricevuta" || conIva) && d.rit;
    const rit = ritenutaAmm ? r2(imponibile * 0.2) : 0;
    const totaleDoc = r2(imponibile + iva + bolloAdd);
    const netto = r2(totaleDoc - rit);
    return { lines, imponibile, iva, bollo, bolloAdd, bolloDovuto, rit, ritenutaAmm, totaleDoc, netto, regime, conIva };
  }

  // Dati mancanti per poter emettere il documento
  function missing(d, profile) {
    const out = [];
    const c = d.client || {};
    if (!profile.nome || !profile.cognome) out.push("il tuo nome e cognome (Profilo)");
    if (!cfOk(profile.cf)) out.push("il tuo codice fiscale (Profilo)");
    if (!profile.via || !/^\d{5}$/.test(profile.cap || "") || !profile.citta) out.push("il tuo indirizzo completo (Profilo)");
    if (d.kind === "fattura" && !pivaOk(profile.piva)) out.push("la tua partita IVA (Profilo)");
    if (!c.name) out.push("il nome del cliente");
    if (c.type === "azienda" && !pivaOk(c.piva) && !cfOk(c.cf)) out.push("partita IVA o codice fiscale del cliente");
    if (c.type !== "azienda" && !cfOk(c.cf)) out.push("il codice fiscale del cliente");
    if (d.kind === "fattura" && (!c.via || !/^\d{5}$/.test(c.cap || "") || !c.citta)) out.push("l'indirizzo completo del cliente");
    if (!(d.lines || []).some((l) => +l.price > 0)) out.push("almeno una voce con importo");
    return out;
  }

  const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  const cut = (s, n) => String(s || "").trim().slice(0, n);
  const tag = (name, val) => val === "" || val == null ? "" : "<" + name + ">" + esc(val) + "</" + name + ">";
  const sede = (o) => "<Sede>" + tag("Indirizzo", cut(o.via, 60)) + tag("CAP", o.cap) + tag("Comune", cut(o.citta, 60)) + (o.prov ? tag("Provincia", String(o.prov).toUpperCase().slice(0, 2)) : "") + tag("Nazione", "IT") + "</Sede>";

  const DICITURA_RF19 = "Operazione effettuata ai sensi dell'art. 1, commi da 54 a 89, della Legge n. 190/2014 - regime forfettario. Si richiede la non applicazione della ritenuta alla fonte a titolo d'acconto ai sensi dell'art. 1, comma 67, della Legge n. 190/2014.";

  function xml(d, profile) {
    const k = calc(d, profile), c = d.client || {};
    const prog = (String(d.num || "").replace(/[^A-Za-z0-9]/g, "") || "1").slice(-10);
    const cfMe = String(profile.cf || "").toUpperCase();
    const sdi = c.type === "azienda" && /^[A-Za-z0-9]{7}$/.test(c.sdi || "") ? c.sdi.toUpperCase() : "0000000";
    let L = [];
    L.push('<?xml version="1.0" encoding="UTF-8"?>');
    L.push('<p:FatturaElettronica versione="FPR12" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" xmlns:p="http://ivaservizi.agenziaentrate.gov.it/docs/xsd/fatture/v1.2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">');
    L.push("<FatturaElettronicaHeader>");
    L.push("<DatiTrasmissione><IdTrasmittente><IdPaese>IT</IdPaese>" + tag("IdCodice", cfMe) + "</IdTrasmittente>" + tag("ProgressivoInvio", prog) + "<FormatoTrasmissione>FPR12</FormatoTrasmissione>" + tag("CodiceDestinatario", sdi) + (sdi === "0000000" && c.pec ? tag("PECDestinatario", c.pec) : "") + "</DatiTrasmissione>");
    L.push("<CedentePrestatore><DatiAnagrafici><IdFiscaleIVA><IdPaese>IT</IdPaese>" + tag("IdCodice", profile.piva) + "</IdFiscaleIVA>" + tag("CodiceFiscale", cfMe) + "<Anagrafica>" + tag("Nome", cut(profile.nome, 60)) + tag("Cognome", cut(profile.cognome, 60)) + "</Anagrafica>" + tag("RegimeFiscale", k.regime) + "</DatiAnagrafici>" + sede(profile) + "</CedentePrestatore>");
    let ana = "<DatiAnagrafici>";
    if (c.type === "azienda" && pivaOk(c.piva)) ana += "<IdFiscaleIVA><IdPaese>IT</IdPaese>" + tag("IdCodice", c.piva) + "</IdFiscaleIVA>";
    if (c.cf) ana += tag("CodiceFiscale", String(c.cf).toUpperCase());
    if (c.type === "azienda") ana += "<Anagrafica>" + tag("Denominazione", cut(c.name, 80)) + "</Anagrafica>";
    else { const parts = String(c.name || "").trim().split(/\s+/); const nome = parts.shift() || ""; ana += "<Anagrafica>" + tag("Nome", cut(nome, 60)) + tag("Cognome", cut(parts.join(" ") || nome, 60)) + "</Anagrafica>"; }
    ana += "</DatiAnagrafici>";
    L.push("<CessionarioCommittente>" + ana + sede(c) + "</CessionarioCommittente>");
    L.push("</FatturaElettronicaHeader>");
    L.push("<FatturaElettronicaBody><DatiGenerali><DatiGeneraliDocumento><TipoDocumento>TD01</TipoDocumento><Divisa>EUR</Divisa>" + tag("Data", d.date) + tag("Numero", d.num));
    if (k.conIva && k.rit) L.push("<DatiRitenuta><TipoRitenuta>RT01</TipoRitenuta>" + tag("ImportoRitenuta", f2(k.rit)) + "<AliquotaRitenuta>20.00</AliquotaRitenuta><CausalePagamento>A</CausalePagamento></DatiRitenuta>");
    if (k.bollo) L.push("<DatiBollo><BolloVirtuale>SI</BolloVirtuale><ImportoBollo>2.00</ImportoBollo></DatiBollo>");
    L.push(tag("ImportoTotaleDocumento", f2(k.totaleDoc)));
    if (k.regime === "RF19") L.push(DICITURA_RF19.split(/(?<=\.) (?=Si richiede)/).map((t) => tag("Causale", t)).join(""));
    L.push("</DatiGeneraliDocumento></DatiGenerali><DatiBeniServizi>");
    let n = 0;
    for (const l of k.lines) {
      n++;
      L.push("<DettaglioLinee>" + tag("NumeroLinea", n) + tag("Descrizione", cut(l.desc || "Servizio di stampa 3D", 1000)) + tag("Quantita", (+l.qty || 1).toFixed(2)) + tag("PrezzoUnitario", f2(l.price)) + tag("PrezzoTotale", f2(l.tot)) + (k.conIva ? "<AliquotaIVA>22.00</AliquotaIVA>" + (k.rit ? "<Ritenuta>SI</Ritenuta>" : "") : "<AliquotaIVA>0.00</AliquotaIVA><Natura>N2.2</Natura>") + "</DettaglioLinee>");
    }
    if (k.bolloAdd) { n++; L.push("<DettaglioLinee>" + tag("NumeroLinea", n) + "<Descrizione>Rimborso imposta di bollo</Descrizione><Quantita>1.00</Quantita><PrezzoUnitario>2.00</PrezzoUnitario><PrezzoTotale>2.00</PrezzoTotale><AliquotaIVA>0.00</AliquotaIVA><Natura>N1</Natura></DettaglioLinee>"); }
    if (k.conIva) L.push("<DatiRiepilogo><AliquotaIVA>22.00</AliquotaIVA>" + tag("ImponibileImporto", f2(k.imponibile)) + tag("Imposta", f2(k.iva)) + "<EsigibilitaIVA>I</EsigibilitaIVA></DatiRiepilogo>");
    else L.push("<DatiRiepilogo><AliquotaIVA>0.00</AliquotaIVA><Natura>N2.2</Natura>" + tag("ImponibileImporto", f2(k.imponibile)) + "<Imposta>0.00</Imposta><RiferimentoNormativo>Art. 1, c. 54-89, L. 190/2014</RiferimentoNormativo></DatiRiepilogo>");
    if (k.bolloAdd) L.push("<DatiRiepilogo><AliquotaIVA>0.00</AliquotaIVA><Natura>N1</Natura><ImponibileImporto>2.00</ImponibileImporto><Imposta>0.00</Imposta><RiferimentoNormativo>Escluse art. 15 DPR 633/72</RiferimentoNormativo></DatiRiepilogo>");
    L.push("</DatiBeniServizi>");
    const iban = String(profile.iban || "").replace(/\s/g, "").toUpperCase();
    L.push("<DatiPagamento><CondizioniPagamento>TP02</CondizioniPagamento><DettaglioPagamento>" + tag("ModalitaPagamento", d.pay || "MP05") + tag("ImportoPagamento", f2(k.netto)) + ((d.pay || "MP05") === "MP05" && /^IT\d{2}[A-Z]\d{10}[0-9A-Z]{12}$/.test(iban) ? tag("IBAN", iban) : "") + "</DettaglioPagamento></DatiPagamento>");
    L.push("</FatturaElettronicaBody></p:FatturaElettronica>");
    const name = "IT" + cfMe + "_" + prog.padStart(5, "0").slice(-5) + ".xml";
    return { text: L.join("\n"), name };
  }

  window.ZFISC = { pivaOk, cfOk, calc, missing, xml, BOLLO_SOGLIA, DICITURA_RF19, r2 };
})();
