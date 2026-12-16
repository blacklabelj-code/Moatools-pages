/* MoaTools · Airbnb CSV payout & Schedule E summary
 * Vanilla JS, no dependencies, no network. The parsing and classification
 * rules here are the same ones the paid workbook implements (see src/model.py).
 */
(function () {
  "use strict";

  // ---------------------------------------------------------------- helpers
  var $ = function (id) { return document.getElementById(id); };

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var PAYOUT_RE = /payout|transfer|deposit|withdraw/;
  var ADJ_RE = /adjust|refund|cancel|resolution/;

  var ALIASES = {
    date: ["date", "transactiondate", "activitydate", "payoutdate", "reservationdate", "createdat",
      "datum", "fecha", "data", "dateopération", "dateoperation", "datotransazione", "날짜"],
    type: ["type", "transactiontype", "activitytype", "kind", "typ", "tipo", "活动类型", "유형", "타입"],
    conf: ["confirmationcode", "confirmation", "confirmationid", "reservationcode", "confirmationnumber",
      "bestätigungscode", "bestatigungscode", "bestätigung", "codeconfirmation", "códigodeconfirmación",
      "codigodeconfirmacao", "codicediconferma", "bevestigingscode", "확인코드"],
    booking: ["bookingdate", "bookeddate", "bookingcreated", "buchungsdatum", "fechadereserva", "datadèreserva", "datadoreserva"],
    start: ["startdate", "checkin", "checkindate", "arrival", "arrivaldate", "anreise", "arrivée", "llegada", "arrivo", "aankomst", "체크인"],
    end: ["enddate", "checkout", "checkoutdate", "departure", "departuredate", "abreise", "départ", "salida", "partenza", "vertrek", "체크아웃"],
    nights: ["nights", "numberofnights", "lodgingnights", "nightcount", "nächte", "nuits", "noches", "noites", "notti", "nachten", "숙박일"],
    guest: ["guest", "guestname", "traveler", "travelername", "customer", "customername", "gast", "gäste", "voyageur", "huésped", "hóspede", "ospite", "게스트"],
    listing: ["listing", "listingname", "property", "propertyname", "listingnickname", "unit", "unterkunft", "annonce", "anuncio", "anúncio", "annuncio", "advertentie", "숙소"],
    details: ["details", "description", "memo", "note", "notes", "beschreibung", "détails", "detalles", "detalhes", "dettagli", "세부정보"],
    ref: ["referencecode", "reference", "transactionid", "referenzcode", "référence"],
    currency: ["currency", "currencycode", "ccy", "währung", "wahrung", "devise", "moneda", "moeda", "valuta", "valuta", "통화"],
    amount: ["amount", "netamount", "netamounts", "netpayout", "payoutamount", "net", "betrag", "montant", "importe", "valor", "importo", "bedrag", "금액", "auszahlung", "versement", "pago", "pagamento", "uitbetaling"],
    paidout: ["paidout", "payouttotal", "amountpaidout", "paid", "ausgezahlt", "versé"],
    fee: ["servicefee", "hostservicefee", "airbnbservicefee", "hostfee", "platformfee", "commission",
      "servicegebühr", "servicegebuhr", "fraisdeservice", "comisióndeservicio", "comissaodeservico",
      "commissionediservizio", "servicekosten", "서비스수수료"],
    fastpay: ["fastpayfee", "fastpay"],
    cleaning: ["cleaningfee", "cleaningfees", "cleaning", "reinigungsgebühr", "reinigung", "fraisde ménage",
      "fraisdemenage", "tarifadelimpieza", "taxadelimpeza", "spesedipulizia", "schoonmaakkosten", "청소비"],
    gross: ["grossearnings", "grossamount", "grossamounts", "gross", "earnings", "grossbooking", "bookingamount",
      "bruttoeinnahmen", "brutto", "revenusbruts", "ingresosbrutos", "ganhosbrutos", "guadagnilordi",
      "brutoinkomsten", "총수익"],
    tax: ["occupancytaxes", "occupancytax", "lodgingtax", "tourismtax", "salestax", "taxes", "tax",
      "beherbergungssteuer", "kurtaxe", "taxedeséjour", "impuestosdeocupación", "impostosdeocupação",
      "tassedisoggiorno", "toeristenbelasting", "숙박세"],
    year: ["earningsyear", "taxyear", "fiscalyear", "year", "jahr", "année", "año", "ano", "jaar"]
  };

  var FIELD_LABEL = {
    date: "date", type: "type", conf: "confirmation code", listing: "listing",
    nights: "nights", gross: "gross earnings", cleaning: "cleaning fee",
    fee: "service fee", tax: "occupancy tax", amount: "amount", currency: "currency"
  };

  function normHeader(s) {
    return String(s == null ? "" : s)
      .replace(/^\uFEFF/, "")
      .toLowerCase()
      .replace(/[\s_\-./\\()[\]:;,'"·]/g, "");
  }

  // ------------------------------------------------------------------ numbers
  function parseMoney(raw) {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === "number") return isFinite(raw) ? raw : null;
    var s = String(raw).trim();
    if (!s || /^(n\/?a|none|-|—|–)$/i.test(s)) return null;
    var neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    s = s.replace(/\b(USD|EUR|GBP|CAD|AUD|NZD|CHF|SEK|NOK|DKK|ZAR|MXN|BRL|INR|JPY|KRW|SGD|HKD)\b/gi, "");
    s = s.replace(/[^0-9.,+\-\s]/g, "").replace(/\s/g, "");
    if (!s) return null;
    if (/-$/.test(s)) { neg = true; s = s.replace(/-+$/, ""); }
    if (/^-/.test(s)) { neg = true; s = s.replace(/^-+/, ""); }
    s = s.replace(/^\+/, "");
    if (!s || s === "." || s === ",") return null;
    var hasDot = s.indexOf(".") !== -1, hasComma = s.indexOf(",") !== -1;
    if (hasDot && hasComma) {
      s = s.lastIndexOf(",") > s.lastIndexOf(".")
        ? s.replace(/\./g, "").replace(/,/g, ".")
        : s.replace(/,/g, "");
    } else if (hasComma) {
      var parts = s.split(",");
      s = (parts.length === 2 && parts[1].length !== 3) ? parts[0] + "." + parts[1] : s.replace(/,/g, "");
    }
    var v = parseFloat(s);
    if (!isFinite(v)) return null;
    return neg ? -Math.abs(v) : v;
  }

  function parseCount(raw) {
    var v = parseMoney(raw);
    return v === null ? 0 : Math.round(v);
  }

  // -------------------------------------------------------------------- dates
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

  function mk(y, m, d) {
    if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
    return { y: y, m: m, d: d };
  }

  function parseDate(raw, dayFirst) {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === "object" && raw.y) return raw;
    var s = String(raw).trim();
    if (!s) return null;
    if (/^\d{5}(\.\d+)?$/.test(s)) {           // Excel serial date
      var serial = parseFloat(s);
      if (serial > 20000 && serial < 80000) {
        var ms = Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000;
        var dt = new Date(ms);
        return mk(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      }
    }
    var iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (iso) return mk(+iso[1], +iso[2], +iso[3]);
    var num = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
    if (num) {
      var a = +num[1], b = +num[2], y = +num[3];
      if (y < 100) y += y < 70 ? 2000 : 1900;
      var sep = s.charAt(2);
      if (a > 12 && b <= 12) return mk(y, b, a);      // 18/01/2026 — day first
      if (sep === "." || dayFirst) return mk(y, b, a); // 05.02.2026 — European order
      return mk(y, a, b);
    }
    var dmy = s.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,})[\s,-]+(\d{2,4})$/);
    if (dmy) {
      var m1 = MON[dmy[2].slice(0, 4).toLowerCase()] || MON[dmy[2].slice(0, 3).toLowerCase()];
      var y1 = +dmy[3]; if (y1 < 100) y1 += 2000;
      return mk(y1, m1, +dmy[1]);
    }
    var mdy = s.match(/^([A-Za-z]{3,})\.?[\s-]+(\d{1,2}),?[\s-]+(\d{2,4})$/);
    if (mdy) {
      var m2 = MON[mdy[1].slice(0, 4).toLowerCase()] || MON[mdy[1].slice(0, 3).toLowerCase()];
      var y2 = +mdy[3]; if (y2 < 100) y2 += 2000;
      return mk(y2, m2, +mdy[2]);
    }
    return null;
  }

  function dayNumber(d) {
    return d ? Math.round(Date.UTC(d.y, d.m - 1, d.d) / 86400000) : null;
  }
  function dateText(d) {
    if (!d) return "";
    return d.y + "-" + String(d.m).padStart(2, "0") + "-" + String(d.d).padStart(2, "0");
  }

  // --------------------------------------------------------------- CSV reader
  function detectDelimiter(text) {
    var head = text.split(/\r?\n/).slice(0, 6).join("\n").replace(/"[^"]*"/g, "");
    var counts = [[",", 0], ["\t", 0], [";", 0], ["|", 0]];
    for (var i = 0; i < head.length; i++) {
      for (var k = 0; k < counts.length; k++) if (head[i] === counts[k][0]) counts[k][1]++;
    }
    counts.sort(function (a, b) { return b[1] - a[1]; });
    return counts[0][1] > 0 ? counts[0][0] : ",";
  }

  function parseDelimited(text, delim) {
    var rows = [], row = [], field = "", inQ = false, i = 0, c;
    while (i < text.length) {
      c = text[i];
      if (inQ) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQ = false; i++; continue;
        }
        field += c; i++; continue;
      }
      if (c === '"') { inQ = true; i++; continue; }
      if (c === delim) { row.push(field); field = ""; i++; continue; }
      if (c === "\r") { i++; continue; }
      if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
      field += c; i++;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) {
      return r.some(function (v) { return String(v).trim() !== ""; });
    });
  }

  function mapHeader(row) {
    var map = {}, used = {};
    row.forEach(function (cell, idx) {
      var key = normHeader(cell);
      if (!key) return;
      Object.keys(ALIASES).forEach(function (field) {
        if (map[field] !== undefined) return;
        if (ALIASES[field].indexOf(key) !== -1) { map[field] = idx; used[field] = String(cell).trim(); }
      });
    });
    return map;
  }

  function headerScore(row) {
    var map = mapHeader(row);
    return Object.keys(map).length;
  }

  // -------------------------------------------------------------- parse a file
  function parseFile(text, fileName) {
    var delim = detectDelimiter(text);
    var raw = parseDelimited(text, delim);
    if (!raw.length) return { error: "The file looks empty." };

    var headerIdx = -1, best = 0;
    for (var i = 0; i < Math.min(raw.length, 12); i++) {
      var score = headerScore(raw[i]);
      if (score > best && score >= 3) { best = score; headerIdx = i; }
    }
    if (headerIdx === -1) {
      // last resort: treat the first row as the header if it has distinct text cells
      headerIdx = 0;
      if (headerScore(raw[0]) < 3) {
        return {
          error: "No header row found. Export the file from Airbnb (Payments → Transactions → Export CSV) or add a header row with column names such as Date, Type, Listing, Gross Earnings and Amount."
        };
      }
    }

    var map = mapHeader(raw[headerIdx]);
    var grossMapped = map.gross !== undefined;
    var warnings = [];
    if (map.date === undefined) return { error: "This file has no date column — I need one to group income by month." };
    if (map.gross === undefined && map.amount === undefined) {
      return { error: "This file has neither a Gross Earnings nor an Amount column, so there is no money to add up." };
    }

    // dd/mm vs mm/dd: settle it for the whole file, not row by row
    var dayFirst = false;
    for (var d = headerIdx + 1; d < raw.length; d++) {
      var dv = raw[d][map.date];
      var dm = String(dv == null ? "" : dv).trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}$/);
      if (!dm) continue;
      var da = +dm[1], db = +dm[2];
      if (da > 12 && db <= 12) { dayFirst = true; break; }
      if (db > 12 && da <= 12) { dayFirst = false; break; }
    }

    var rows = [], skipped = [], badDates = 0;
    for (var r = headerIdx + 1; r < raw.length; r++) {
      var line = raw[r];
      var get = function (field) { return map[field] === undefined ? "" : (line[map[field]] === undefined ? "" : line[map[field]]); };
      var parsed = {
        line: r + 1,
        date: parseDate(get("date"), dayFirst),
        type: String(get("type") || "").trim(),
        conf: String(get("conf") || "").trim(),
        listing: String(get("listing") || "").trim(),
        guest: String(get("guest") || "").trim(),
        details: String(get("details") || "").trim(),
        nights: parseCount(get("nights")),
        gross: parseMoney(get("gross")),
        cleaning: parseMoney(get("cleaning")),
        fee: parseMoney(get("fee")),
        fastpay: parseMoney(get("fastpay")),
        tax: parseMoney(get("tax")),
        amount: parseMoney(get("amount")),
        paidout: parseMoney(get("paidout")),
        currency: String(get("currency") || "").trim(),
        blanks: line.every(function (v) { return String(v).trim() === ""; })
      };
      if (parsed.blanks) continue;
      if (!parsed.date) {
        badDates++;
        // a row with no readable date cannot be placed in a year
        if (!parsed.type && parsed.amount === null) continue;
      }
      if (!parsed.type) parsed.type = parsed.gross ? "Reservation" : (parsed.amount !== null ? "Other" : "");
      var n = normalizeRow(parsed, grossMapped);
      n.raw = parsed;
      rows.push(n);
      if (!n.income && !n.payout) skipped.push(n);
    }

    if (!rows.length) return { error: "I read the header but found no transaction rows underneath it." };

    return {
      fileName: fileName || "your file",
      delimiter: delim,
      dayFirst: dayFirst,
      map: map,
      grossMapped: grossMapped,
      rows: rows,
      skipped: skipped,
      badDates: badDates,
      warnings: warnings
    };
  }

  // ----------------------------------------------------------- classification
  // Same contract as src/model.py normalize():
  //   income rows carry gross - fee; payout rows are money movement only.
  function normalizeRow(t, grossMapped) {
    var type = String(t.type || "");
    var low = type.toLowerCase();
    var grossRaw = t.gross || 0;
    var amountRaw = t.amount === null || t.amount === undefined ? 0 : t.amount;
    var fee = Math.abs(t.fee || 0) + Math.abs(t.fastpay || 0);
    var cleaning = Math.abs(t.cleaning || 0);
    var tax = Math.abs(t.tax || 0);
    var isPayout = PAYOUT_RE.test(low);
    var isAdj = ADJ_RE.test(low);
    var income = false, gross = 0, why = "";

    if (isPayout) {
      why = "payout to your bank (money movement, not new income)";
    } else if (grossRaw) {
      income = true;
      gross = isAdj ? grossRaw : Math.abs(grossRaw);
    } else if (isAdj && amountRaw) {
      income = true; gross = amountRaw;
    } else if (!grossMapped && amountRaw) {
      income = true; gross = Math.abs(amountRaw) + fee;
    } else {
      why = !low ? "no type and no amount" : "no earnings on this line";
    }

    var nights = t.nights || 0;
    if (!nights && t.start && t.end) {
      var diff = dayNumber(t.end) - dayNumber(t.start);
      if (diff > 0 && diff < 400) nights = diff;
    }

    return {
      line: t.line, date: t.date, type: type,
      listing: t.listing || "", nights: nights, guest: t.guest || "",
      conf: t.conf || "", details: t.details || "", currency: t.currency || "",
      gross: income ? round2(gross) : 0,
      cleaning: income ? round2(cleaning) : 0,
      fee: income ? round2(fee) : 0,
      tax: income ? round2(tax) : 0,
      net: income ? round2(gross - fee) : 0,
      income: income,
      payout: isPayout ? Math.abs(amountRaw) : 0,
      adjust: income && isAdj,
      why: why,
      rawAmount: amountRaw
    };
  }

  function round2(v) { return Math.round((v + Number.EPSILON) * 100) / 100; }

  // ------------------------------------------------------------- aggregation
  function summarise(data) {
    var rows = data.rows;
    var income = rows.filter(function (r) { return r.income; });
    var payouts = rows.filter(function (r) { return r.payout > 0; });

    var sum = function (list, key) {
      return round2(list.reduce(function (a, r) { return a + (r[key] || 0); }, 0));
    };

    var gross = sum(income, "gross");
    var fee = sum(income, "fee");
    var cleaning = sum(income, "cleaning");
    var tax = sum(income, "tax");
    var net = sum(income, "net");
    var nights = income.reduce(function (a, r) { return a + (r.nights || 0); }, 0);
    var payoutTotal = round2(payouts.reduce(function (a, r) { return a + Math.abs(r.payout); }, 0));

    var byListing = {};
    income.forEach(function (r) {
      var key = r.listing || "Unassigned";
      var b = byListing[key] || (byListing[key] = { name: key, bookings: 0, nights: 0, gross: 0, cleaning: 0, fee: 0, tax: 0, net: 0 });
      b.bookings++; b.nights += r.nights || 0;
      b.gross += r.gross; b.cleaning += r.cleaning; b.fee += r.fee; b.tax += r.tax; b.net += r.net;
    });
    var listings = Object.keys(byListing).map(function (k) { return byListing[k]; });
    listings.forEach(function (b) {
      ["gross", "cleaning", "fee", "tax", "net"].forEach(function (k) { b[k] = round2(b[k]); });
      b.adr = b.nights ? round2(b.gross / b.nights) : 0;
      b.share = gross ? b.gross / gross : 0;
    });
    listings.sort(function (a, b) { return b.gross - a.gross; });

    var monthly = [];
    for (var m = 1; m <= 12; m++) {
      var mr = income.filter(function (r) { return r.date && r.date.m === m; });
      var n = mr.reduce(function (a, r) { return a + (r.nights || 0); }, 0);
      var g = sum(mr, "gross"), f = sum(mr, "fee");
      monthly.push({
        m: m, label: MONTHS[m - 1], bookings: mr.length, nights: n,
        gross: g, fee: f, net: round2(g - f),
        adr: n ? round2(g / n) : 0
      });
    }

    var years = {};
    income.forEach(function (r) { if (r.date) years[r.date.y] = (years[r.date.y] || 0) + 1; });
    var dates = income.map(function (r) { return r.date; }).filter(Boolean).sort(function (a, b) { return dayNumber(a) - dayNumber(b); });

    var dupes = {};
    income.forEach(function (r) {
      if (!r.conf) return;
      var k = r.conf + "|" + dateText(r.date) + "|" + r.gross;
      dupes[k] = (dupes[k] || 0) + 1;
    });
    var dupeCount = Object.keys(dupes).filter(function (k) { return dupes[k] > 1; }).length;

    var currencies = {};
    rows.forEach(function (r) { if (r.currency) currencies[r.currency] = (currencies[r.currency] || 0) + 1; });
    var curList = Object.keys(currencies);
    var currency = curList.length ? curList.sort(function (a, b) { return currencies[b] - currencies[a]; })[0] : "USD";

    var missingListing = income.filter(function (r) { return !r.listing; }).length;
    var amountOnly = rows.filter(function (r) { return !r.income && !r.payout && r.rawAmount; }).length;

    return {
      rows: rows, income: income, payouts: payouts, skipped: data.skipped,
      gross: gross, fee: fee, cleaning: cleaning, tax: tax, net: net,
      nights: nights, bookings: income.length, payoutTotal: payoutTotal,
      payoutRows: payouts.length, listings: listings, monthly: monthly,
      currency: currency, currencies: curList.length,
      badDates: data.badDates, dupes: dupeCount, missingListing: missingListing,
      amountOnly: amountOnly, years: Object.keys(years).sort(),
      first: dates[0] || null, last: dates[dates.length - 1] || null,
      adjustRows: income.filter(function (r) { return r.adjust; }).length,
      gap: payouts.length ? round2(net - payoutTotal) : null
    };
  }

  // -------------------------------------------------------------- formatting
  var SYMBOL = { USD: "$", EUR: "€", GBP: "£", CAD: "CA$", AUD: "A$", NZD: "NZ$", JPY: "¥", KRW: "₩", CHF: "CHF ", SEK: "SEK ", NOK: "NOK ", DKK: "DKK ", MXN: "MX$", BRL: "R$", INR: "₹", ZAR: "R" };

  var state = { currency: "USD" };

  function money(v, opts) {
    var n = Number(v || 0);
    var abs = Math.abs(n);
    var body = abs.toLocaleString("en-US", { minimumFractionDigits: (opts && opts.cents === false) ? 0 : 2, maximumFractionDigits: (opts && opts.cents === false) ? 0 : 2 });
    var sym = SYMBOL[state.currency] || (state.currency + " ");
    return (n < 0 ? "−" : "") + sym + body;
  }
  function pct(v, d) { return (Number(v || 0) * 100).toFixed(d === undefined ? 1 : d) + "%"; }
  function int(v) { return Number(v || 0).toLocaleString("en-US"); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // ------------------------------------------------------------------ chart
  function chartSVG(monthly) {
    var W = 720, H = 232, padL = 52, padR = 8, padT = 12, padB = 26;
    var iw = W - padL - padR, ih = H - padT - padB;
    var max = Math.max.apply(null, monthly.map(function (r) { return Math.max(r.gross, r.net); }).concat([1]));
    var step = niceStep(max / 4);
    var top = Math.ceil(max / step) * step;
    var y = function (v) { return padT + ih - (v / top) * ih; };
    var band = iw / 12, bw = Math.min(14, band * 0.28);

    var g = "";
    for (var v = 0; v <= top + 0.001; v += step) {
      g += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" />';
      g += '<text x="' + (padL - 7) + '" y="' + (y(v) + 3.4).toFixed(1) + '" text-anchor="end">' + shortMoney(v) + "</text>";
    }

    var bars = "";
    monthly.forEach(function (r, idx) {
      var cx = padL + band * idx + band / 2;
      var x1 = cx - bw - 1.5, x2 = cx + 1.5;
      var h1 = Math.max(0, padT + ih - y(r.gross));
      var h2 = Math.max(0, padT + ih - y(r.net));
      if (r.gross > 0) {
        bars += '<rect class="bar-gross" x="' + x1.toFixed(1) + '" y="' + y(r.gross).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h1.toFixed(1) + '" rx="2"><title>' + r.label + " gross " + money(r.gross) + "</title></rect>";
        bars += '<rect class="bar-net" x="' + x2.toFixed(1) + '" y="' + y(r.net).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h2.toFixed(1) + '" rx="2"><title>' + r.label + " net " + money(r.net) + "</title></rect>";
      }
      bars += '<text x="' + cx.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + r.label + "</text>";
    });

    return '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Gross earnings and net payout by month">' +
      '<g class="grid">' + g + "</g>" + bars + "</svg>" +
      '<div class="legend"><span><i style="background:#1C3E6B"></i>Gross earnings</span>' +
      '<span><i style="background:#12A47F"></i>Net payout</span></div>';
  }

  function niceStep(raw) {
    if (!raw || !isFinite(raw)) return 1;
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var norm = raw / mag;
    var nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
    return nice * mag;
  }
  function shortMoney(v) {
    var sym = SYMBOL[state.currency] || "";
    if (v >= 1000) return sym + (v / 1000).toFixed(v >= 10000 ? 0 : 1) + "k";
    return sym + Math.round(v);
  }

  // ----------------------------------------------------------------- render
  function render(data) {
    var s = summarise(data);
    state.currency = s.currency;
    var period = s.first && s.last ? (s.first.y === s.last.y ? String(s.first.y) : s.first.y + "–" + s.last.y) : "—";
    var taxInside = $("taxflag") && $("taxflag").checked;

    $("rep-title").textContent = "Rental income summary";
    $("rep-meta").textContent = data.fileName + " · " + int(s.rows.length) + " lines · " +
      int(s.bookings) + " bookings · " + (s.first ? dateText(s.first) + " → " + dateText(s.last) : "no dates") +
      " · " + (s.years.length > 1 ? "years " + s.years.join(", ") : "tax year " + (s.years[0] || "—"));
    if ($("print-meta")) {
      $("print-meta").textContent = data.fileName + " · " + int(s.rows.length) + " lines · " +
        (s.first ? dateText(s.first) + " → " + dateText(s.last) : "") + " · printed " + new Date().toISOString().slice(0, 10) +
        " · MoaTools free tool (all figures from the file you loaded)";
    }

    // warnings
    var w = [];
    if (!s.bookings) w.push("No income rows were found. Is this Airbnb's transaction history? The header row has to be included.");
    if (data.badDates) w.push(int(data.badDates) + " line(s) had a date this page could not read — they are counted in the file size but not in any month.");
    if (s.amountOnly) w.push(int(s.amountOnly) + " line(s) carry an amount but no earnings and no payout marker (for example a fee line). They are listed in “What was read”.");
    if (data.map.tax === undefined) w.push("No occupancy-tax column in this file, so occupancy tax shows 0. Airbnb calls it “Occupancy Taxes”.");
    if (!data.grossMapped) w.push("No gross-or-gross-earnings column found — income was taken from the Amount column and platform fees added back.");
    if (s.missingListing) w.push(int(s.missingListing) + " income line(s) have no listing name; they are grouped under “Unassigned”.");
    if (s.dupes) w.push(int(s.dupes) + " confirmation code(s) appear more than once with the same date and amount — check they are not a double export.");
    var wb = $("warnings");
    if (w.length) {
      wb.hidden = false;
      wb.innerHTML = "<b>Worth a look before you send these numbers anywhere</b><ul>" +
        w.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    } else {
      wb.hidden = true;
    }

    // KPI cards
    var kpi = [
      { k: "Gross earnings", v: money(s.gross), s: int(s.bookings) + " bookings · " + int(s.nights) + " nights", accent: true },
      { k: "Net payout", v: money(s.net), s: "after " + money(s.fee) + " of platform fees" },
      { k: "Host service fee", v: money(s.fee), s: pct(s.gross ? s.fee / s.gross : 0) + " of gross earnings" },
      { k: "Cleaning fees collected", v: money(s.cleaning), s: "part of gross earnings, not a separate line" },
      { k: "Occupancy tax collected", v: money(s.tax), s: "remitted by Airbnb — never your income" },
      { k: s.nights ? "Average nightly rate" : "Effective fee rate", v: s.nights ? money(s.gross / s.nights) : pct(s.gross ? s.fee / s.gross : 0), s: s.nights ? int(s.nights) + " nights across " + s.listings.length + " listing(s)" : "" }
    ];
    $("kpis").innerHTML = kpi.map(function (c) {
      return '<div class="kpi' + (c.accent ? " accent" : "") + '"><div class="k">' + esc(c.k) + '</div><div class="v num">' + c.v + '</div><div class="s">' + esc(c.s) + "</div></div>";
    }).join("");

    // listings
    var lt = '<table class="tbl"><thead><tr><th>Listing</th><th class="n">Bookings</th><th class="n">Nights</th><th class="n">Gross</th><th class="n">Cleaning</th><th class="n">Fees</th><th class="n">Net</th><th class="n hide-sm">ADR</th></tr></thead><tbody>';
    s.listings.forEach(function (b) {
      lt += "<tr><td class=\"lh\">" + esc(b.name) + "</td><td class=\"n\">" + int(b.bookings) + "</td><td class=\"n\">" + int(b.nights) +
        "</td><td class=\"n\">" + money(b.gross) + "</td><td class=\"n\">" + money(b.cleaning) + "</td><td class=\"n\">" + money(b.fee) +
        "</td><td class=\"n\">" + money(b.net) + "</td><td class=\"n hide-sm\">" + money(b.adr, { cents: false }) + "</td></tr>";
    });
    lt += '</tbody><tfoot><tr><td>Total</td><td class="n">' + int(s.bookings) + '</td><td class="n">' + int(s.nights) +
      '</td><td class="n">' + money(s.gross) + '</td><td class="n">' + money(s.cleaning) + '</td><td class="n">' + money(s.fee) +
      '</td><td class="n">' + money(s.net) + '</td><td class="n hide-sm">' + money(s.nights ? s.gross / s.nights : 0, { cents: false }) + "</td></tr></tfoot></table>";
    $("tbl-listing").innerHTML = lt;

    // quality
    var q = [
      ["Lines read from the file", int(s.rows.length)],
      ["Income rows (reservations & adjustments)", int(s.bookings)],
      ["— of which adjustments / refunds", int(s.adjustRows)],
      ["Payout rows", int(s.payoutRows)],
      ["Lines not counted as income", int(s.skipped.length)],
      ["Listings", s.listings.map(function (b) { return esc(b.name); }).join(", ") || "—"],
      ["Nights booked", int(s.nights)],
      ["Currencies", s.currencies > 1 ? esc(s.currencies + " mixed — totals assume one") : esc(s.currency)],
      ["Columns matched", esc(Object.keys(data.map).map(function (f) { return FIELD_LABEL[f] || f; }).join(", "))]
    ];
    $("tbl-quality").innerHTML = '<table class="tbl wide-fit">' + q.map(function (row) {
      return "<tr><td>" + row[0] + '</td><td class="n">' + row[1] + "</td></tr>";
    }).join("") + "</table>";

    // chart + monthly table
    $("chart").innerHTML = chartSVG(s.monthly);
    $("chart-sub").textContent = "Gross earnings against net payout — " + (s.years.length ? s.years.join(" & ") : "the year in your file") + ".";
    var mt = '<table class="tbl"><thead><tr><th>Month</th><th class="n">Bookings</th><th class="n">Nights</th><th class="n">Gross</th><th class="n">Fees</th><th class="n">Net payout</th><th class="n hide-sm">ADR</th></tr></thead><tbody>';
    s.monthly.forEach(function (r) {
      mt += "<tr><td class=\"lh\">" + r.label + '</td><td class="n">' + int(r.bookings) + '</td><td class="n">' + int(r.nights) +
        '</td><td class="n">' + (r.gross ? money(r.gross) : '<span class="muted">—</span>') + '</td><td class="n">' +
        (r.fee ? money(r.fee) : '<span class="muted">—</span>') + '</td><td class="n">' + (r.net ? money(r.net) : '<span class="muted">—</span>') +
        '</td><td class="n hide-sm">' + (r.adr ? money(r.adr, { cents: false }) : '<span class="muted">—</span>') + "</td></tr>";
    });
    mt += '</tbody><tfoot><tr><td>Year</td><td class="n">' + int(s.bookings) + '</td><td class="n">' + int(s.nights) +
      '</td><td class="n">' + money(s.gross) + '</td><td class="n">' + money(s.fee) + '</td><td class="n">' + money(s.net) +
      '</td><td class="n hide-sm">' + money(s.nights ? s.gross / s.nights : 0, { cents: false }) + "</td></tr></tfoot></table>";
    $("tbl-month").innerHTML = mt;

    // Schedule E
    var rents = round2(taxInside ? s.gross - s.tax : s.gross);
    var rows = [
      ["3", "Rents received", money(rents), taxInside ? "Gross earnings − occupancy tax collected" : "Gross earnings in your file", "strong"],
      ["memo", "Cleaning fees collected — already inside line 3", money(s.cleaning), "Cleaning Fee column", ""],
      ["memo", "Occupancy tax collected — remitted by Airbnb, not income", money(s.tax), "Occupancy Taxes column", ""],
      ["8", "Commissions and platform fees (expense)", money(s.fee), "Service Fee + Fast Pay Fee", "strong"],
      ["5–19", "Advertising · auto &amp; travel · cleaning · insurance · legal · management · interest · repairs · supplies · property tax · utilities · other", '<span class="muted">—</span>', "Your receipts and statements — enter them in the workbook", ""],
      ["18", "Depreciation", '<span class="muted">—</span>', "Building basis (purchase price − land) over 27.5 years", ""],
      ["20", "Total expenses (the lines above that you can fill)", money(s.fee), "Line 8 only, from this file", "total"],
      ["21", "Income before operating expenses and depreciation", money(round2(rents - s.fee)), "Line 3 − line 8", "total"]
    ];
    $("tbl-schedule").innerHTML = '<table class="tbl"><thead><tr><th>Line</th><th>Schedule E item</th><th class="n">Amount</th><th>Where it comes from</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var big = r[4] === "strong" ? ' class="lh"' : r[4] === "total" ? ' class="lh"' : "";
        return '<tr><td class="n muted">' + r[0] + "</td><td" + big + ">" + r[1] + '</td><td class="n">' + r[2] + '</td><td class="muted" style="font-size:12.3px">' + r[3] + "</td></tr>";
      }).join("") + "</tbody></table>" +
      '<p style="font-size:12.4px;color:#64748B;margin-top:10px">Supplementary Schedule E is one page per property. If occupancy tax is <em>inside</em> the gross figure your export reports, tick the box above and line 3 drops by that tax — otherwise leave it off, which is the right answer for Airbnb’s standard export.</p>';

    // reconciliation
    var rec;
    if (s.payoutRows) {
      var ok = Math.abs(s.gap) < 1;
      rec = '<table class="tbl">' +
        "<tr><td>Gross earnings</td><td class=\"n\">" + money(s.gross) + "</td></tr>" +
        "<tr><td>Platform fees</td><td class=\"n\">" + money(-s.fee) + "</td></tr>" +
        '<tr><td class="lh">Net after fees</td><td class="n lh">' + money(s.net) + "</td></tr>" +
        "<tr><td>Payouts found in the file (" + int(s.payoutRows) + ")</td><td class=\"n\">" + money(s.payoutTotal) + "</td></tr>" +
        '<tr><td class="lh">Difference</td><td class="n ' + (ok ? "pos" : "neg") + '">' + money(s.gap) + "</td></tr></table>" +
        '<p style="font-size:12.6px;color:' + (ok ? "#0E7B66" : "#B3261E") + ';margin-top:10px"><b>' +
        (ok ? "The payouts match your income minus fees." : "There is a gap — usually timing: Airbnb pays after checkout, so a late-December stay lands in a January payout.") +
        "</b></p>";
    } else {
      rec = '<p style="font-size:13.4px;color:#35455F;margin-top:10px">This file has no <b>Payout</b> rows, so there is nothing to tick against. Your net figure comes from ' +
        int(s.bookings) + " reservation lines: gross earnings minus the platform fee on each one.</p>" +
        '<p style="font-size:12.6px;color:#64748B;margin-top:8px">Airbnb includes payout rows only when the export covers money movement; a host who banks the payouts can check them against the bank statement in the full workbook.</p>';
    }
    $("recon").innerHTML = rec;

    // limits
    $("limits").innerHTML = '<ul style="margin:10px 0 0 18px;padding:0;font-size:13.2px;color:#35455F;line-height:1.6">' +
      "<li>It reads <b>income</b>. Rent, mortgage interest, insurance, repairs, utilities and supplies are not in an Airbnb CSV.</li>" +
      "<li>Depreciation depends on your purchase price, land value and placed-in-service date — the workbook computes it, this page cannot.</li>" +
      "<li>Nights you (or family) stayed are personal use and change the deductible share. Not modelled here.</li>" +
      "<li>Occupancy tax is collected and remitted by Airbnb in most US states; it is not your income and not your deduction.</li>" +
      "<li>Multi-year files: this page totals every row it reads. Filter the CSV to one tax year first, or check the year line above.</li>" +
      "<li>Not tax advice. Ask a CPA about materially participating, the 14-day rule and your state’s treatment.</li>" +
      "</ul>";
  }

  // --------------------------------------------------------------- CSV export
  function downloadCSV(data) {
    var s = summarise(data);
    var head = ["Date", "Year", "Month", "Type", "Confirmation", "Listing", "Nights", "Guest",
      "Gross earnings", "Cleaning fee", "Service fee", "Occupancy tax", "Net payout", "Income row", "Note"];
    var lines = [head.join(",")];
    data.rows.forEach(function (r) {
      var cells = [
        dateText(r.date), r.date ? r.date.y : "", r.date ? MONTHS[r.date.m - 1] : "", r.type, r.conf, r.listing,
        r.nights || "", r.guest, r.gross ? r.gross.toFixed(2) : "", r.cleaning ? r.cleaning.toFixed(2) : "",
        r.fee ? r.fee.toFixed(2) : "", r.tax ? r.tax.toFixed(2) : "", r.net ? r.net.toFixed(2) : "",
        r.income ? "Yes" : "No", r.payout ? "payout " + r.payout.toFixed(2) : r.why
      ];
      lines.push(cells.map(function (v) {
        var t = String(v == null ? "" : v);
        return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
      }).join(","));
    });
    lines.push("");
    lines.push(["TOTAL", "", "", "", "", "", s.nights, "", s.gross.toFixed(2), s.cleaning.toFixed(2),
      s.fee.toFixed(2), s.tax.toFixed(2), s.net.toFixed(2), "", s.bookings + " income rows"].join(","));

    var blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    var base = (data.fileName || "airbnb").replace(/\.(csv|tsv|txt)$/i, "").replace(/[^\w\-]+/g, "-");
    a.href = url;
    a.download = base + "-schedule-e-summary.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  // ------------------------------------------------------------------- wiring
  var current = null;

  function load(text, name) {
    var data;
    try {
      data = parseFile(text, name);
    } catch (e) {
      showError("I could not read this file (" + (e && e.message ? e.message : "unknown error") + ").");
      return;
    }
    if (data.error) { showError(data.error); return; }
    current = data;
    window.MOA.last = data;
    $("report").hidden = false;
    render(data);
    var y = $("report").getBoundingClientRect().top + window.pageYOffset - 12;
    window.scrollTo({ top: y, behavior: "smooth" });
  }

  function showError(msg) {
    var wb = $("warnings");
    $("report").hidden = false;
    wb.hidden = false;
    wb.innerHTML = "<b>That file did not load</b><ul><li>" + esc(msg) + "</li>" +
      "<li>You can still press “See it with sample data” to see what the report looks like.</li></ul>";
    window.scrollTo({ top: $("report").getBoundingClientRect().top + window.pageYOffset - 12, behavior: "smooth" });
  }

  function readFile(file) {
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) { showError("That file is " + Math.round(file.size / 1048576) + " MB. 20 MB is the limit."); return; }
    var reader = new FileReader();
    reader.onload = function () { load(String(reader.result || ""), file.name); };
    reader.onerror = function () { showError("Your browser could not read the file. Try saving it to the computer first."); };
    reader.readAsText(file, "utf-8");
  }

  document.addEventListener("DOMContentLoaded", function () {
    var drop = $("drop"), file = $("file");

    drop.addEventListener("click", function (e) {
      if (e.target.closest("button")) return;
      file.click();
    });
    drop.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); }
    });
    $("pick").addEventListener("click", function (e) { e.stopPropagation(); file.click(); });
    file.addEventListener("change", function () { readFile(file.files && file.files[0]); file.value = ""; });

    ["dragenter", "dragover"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); });
    });
    drop.addEventListener("drop", function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) readFile(f);
    });

    $("demo").addEventListener("click", function (e) {
      e.stopPropagation();
      if (window.MOA_SAMPLE_CSV) load(window.MOA_SAMPLE_CSV, "sample-airbnb-transactions-2026.csv");
    });

    $("print").addEventListener("click", function () { window.print(); });
    $("export").addEventListener("click", function () { if (current) downloadCSV(current); });
    $("reset").addEventListener("click", function () {
      current = null;
      $("report").hidden = true;
      $("warnings").hidden = true;
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    $("taxflag").addEventListener("change", function () { if (current) render(current); });

    // expose a tiny API so the automated tests can read the numbers
    window.MOA = { parseFile: parseFile, summarise: summarise, load: load, state: state };
  });
})();
