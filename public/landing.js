"use strict";
var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ================= radar scope ================= */
var TYPES = [
  {id:"internship", label:"INTERNSHIPS"},
  {id:"hackathon",  label:"HACKATHONS"},
  {id:"research",   label:"RESEARCH"},
  {id:"ambassador", label:"AMBASSADOR"},
  {id:"builder",    label:"BUILDER"}
];
/* Demo blips: angle = bearing, days = distance from centre (fewer days = closer in). */
var BLIPS = [
  {type:"internship", days:3,  angle:0.65, name:"SWE intern"},
  {type:"hackathon",  days:6,  angle:2.45, name:"48h hackathon"},
  {type:"research",   days:12, angle:4.25, name:"Research fellow", dy:-16},
  {type:"internship", days:18, angle:5.65, name:"ML intern"},
  {type:"builder",    days:28, angle:1.55, name:"Builder program"},
  {type:"ambassador", days:40, angle:3.55, name:"Ambassador", dy:26},
  {type:"hackathon",  days:58, angle:5.05, name:"OSS sprint"},
  {type:"research",   days:80, angle:2.05, name:"Summer research"}
];
var activeTypes = {};
TYPES.forEach(function(t){ activeTypes[t.id] = true; });
var windowDays = 90;

var legend = document.getElementById("typeFilters");
TYPES.forEach(function(t){
  var b = document.createElement("button");
  b.className = "chip"; b.type = "button"; b.textContent = t.label;
  b.setAttribute("aria-pressed","true");
  b.addEventListener("click", function(){
    activeTypes[t.id] = !activeTypes[t.id];
    b.setAttribute("aria-pressed", String(activeTypes[t.id]));
    drawStatic();
  });
  legend.appendChild(b);
});
var winInput = document.getElementById("window");
var winOut = document.getElementById("windowOut");
winInput.addEventListener("input", function(){
  windowDays = Number(winInput.value);
  winOut.textContent = "≤ " + windowDays + " DAYS";
  drawStatic();
});

var canvas = document.getElementById("scope");
var ctx = canvas.getContext("2d");
var sweep = 0, lastT = 0, rafId = null;

function visibleBlips(){
  return BLIPS.filter(function(b){ return activeTypes[b.type] && b.days <= windowDays; });
}
function sizeCanvas(){
  var r = canvas.getBoundingClientRect();
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(280, r.width * dpr);
  canvas.height = Math.max(280, r.height * dpr);
}
function draw(){
  var W = canvas.width, H = canvas.height;
  var cx = W/2, cy = H/2, R = Math.min(W,H)/2 - 14*(W/700+0.6);
  ctx.clearRect(0,0,W,H);

  /* scope face */
  var face = ctx.createRadialGradient(cx,cy,0,cx,cy,R);
  face.addColorStop(0,"rgba(57,255,136,0.10)");
  face.addColorStop(0.75,"rgba(57,255,136,0.04)");
  face.addColorStop(1,"rgba(57,255,136,0.01)");
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(cx,cy,R,0,Math.PI*2); ctx.fill();

  /* range rings: 7 / 30 / 60 / 90 days */
  ctx.font = (11*(W/640+0.55)) + "px 'IBM Plex Mono', monospace";
  function radiusFor(d){ return R * (0.10 + 0.88*Math.pow(d/90, 0.72)); }
  [7,30,60,90].forEach(function(d){
    var rr = radiusFor(d);
    ctx.strokeStyle = d===7 ? "rgba(255,176,46,0.5)" : "rgba(57,255,136,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx,cy,rr,0,Math.PI*2); ctx.stroke();
    ctx.fillStyle = d===7 ? "rgba(255,176,46,0.9)" : "rgba(143,184,160,0.85)";
    ctx.fillText(d+"d", cx + rr*0.72 + 4, cy - rr*0.72);
  });
  /* cross hairs + bearing ticks */
  ctx.strokeStyle = "rgba(57,255,136,0.16)";
  ctx.beginPath();
  ctx.moveTo(cx-R,cy); ctx.lineTo(cx+R,cy);
  ctx.moveTo(cx,cy-R); ctx.lineTo(cx,cy+R);
  ctx.stroke();
  for(var i=0;i<36;i++){
    var a = i*Math.PI/18, len = i%9===0 ? 12 : 6;
    ctx.strokeStyle = "rgba(57,255,136,0.4)";
    ctx.beginPath();
    ctx.moveTo(cx+Math.cos(a)*(R-len), cy+Math.sin(a)*(R-len));
    ctx.lineTo(cx+Math.cos(a)*R, cy+Math.sin(a)*R);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(57,255,136,0.55)"; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx,cy,R,0,Math.PI*2); ctx.stroke();

  /* sweep trail */
  var trail = 1.15;
  for(var s=0;s<44;s++){
    var a0 = sweep - trail*(s/44), a1 = sweep - trail*((s+1)/44);
    ctx.fillStyle = "rgba(57,255,136," + (0.20*(1-s/44)).toFixed(3) + ")";
    ctx.beginPath(); ctx.moveTo(cx,cy);
    ctx.arc(cx,cy,R,a1,a0); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = "rgba(160,255,200,0.95)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx,cy);
  ctx.lineTo(cx+Math.cos(sweep)*R, cy+Math.sin(sweep)*R); ctx.stroke();

  /* blips */
  var scale = W/640 + 0.55;
  visibleBlips().forEach(function(b){
    var rr = radiusFor(b.days);
    var x = cx + Math.cos(b.angle)*rr, y = cy + Math.sin(b.angle)*rr;
    var diff = (sweep - b.angle) % (Math.PI*2);
    if(diff < 0) diff += Math.PI*2;
    var glow = Math.max(0, 1 - diff/2.4);           /* bright just after sweep passes */
    var urgent = b.days <= 7;
    var col = urgent ? "255,176,46" : "57,255,136";
    if(glow > 0.02){
      ctx.fillStyle = "rgba("+col+","+(0.28*glow).toFixed(3)+")";
      ctx.beginPath(); ctx.arc(x,y,(10+16*glow)*scale,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle = "rgba("+col+","+(0.7*glow).toFixed(3)+")"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x,y,(8+22*(1-glow))*scale,0,Math.PI*2); ctx.stroke();
    }
    ctx.fillStyle = "rgba("+col+","+(0.45+0.55*glow).toFixed(3)+")";
    ctx.beginPath(); ctx.arc(x,y,(urgent?5:4.2)*scale,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = "#03130a";
    ctx.beginPath(); ctx.arc(x,y,1.6*scale,0,Math.PI*2); ctx.fill();

    /* label: name + days left, flips near right edge */
    var label = b.name + " · " + b.days + "d";
    ctx.font = "600 " + (11.5*scale) + "px 'IBM Plex Mono', monospace";
    var tw = ctx.measureText(label).width;
    var lx, align;
    if(Math.cos(b.angle) >= 0){ lx = x + 12*scale; align = "left"; }
    else { lx = x - 12*scale; align = "right"; }
    if(align === "left" && lx + tw > W - 6){ lx = x - 12*scale; align = "right"; }
    if(align === "right" && lx - tw < 6){ lx = x + 12*scale; align = "left"; }
    y = y + (b.dy !== undefined ? b.dy : (Math.sin(b.angle) >= 0 ? 13 : -13)) * scale;
    ctx.textAlign = align;
    ctx.fillStyle = "rgba(4,18,11,"+(0.55+0.35*glow).toFixed(3)+")";
    var bx = align==="left" ? lx-5 : lx-tw-5;
    ctx.fillRect(bx, y-11*scale, tw+10, 20*scale);
    ctx.fillStyle = urgent ? "rgba(255,200,110,"+(0.75+0.25*glow).toFixed(3)+")"
                           : "rgba(214,255,230,"+(0.7+0.3*glow).toFixed(3)+")";
    ctx.fillText(label, lx, y + 4*scale);
    ctx.textAlign = "left";
  });

  /* centre: you */
  ctx.fillStyle = "#eafff1";
  ctx.beginPath(); ctx.arc(cx,cy,3.4*scale,0,Math.PI*2); ctx.fill();
  ctx.font = "600 " + (10.5*scale) + "px 'IBM Plex Mono', monospace";
  ctx.fillStyle = "rgba(234,255,241,0.9)";
  ctx.fillText("YOU", cx + 9*scale, cy + 13*scale);

  /* readout */
  ctx.font = (11*scale) + "px 'IBM Plex Mono', monospace";
  ctx.fillStyle = "rgba(143,184,160,0.95)";
  var deg = Math.round(((sweep*180/Math.PI)%360+360)%360);
  ctx.fillText("BRG " + String(deg).padStart(3,"0") + "°  ·  " + visibleBlips().length + " CONTACTS", 8, H-10);
}
function frame(t){
  if(!lastT) lastT = t;
  sweep += (t-lastT)/1000 * 0.55;
  lastT = t;
  draw();
  rafId = requestAnimationFrame(frame);
}
function drawStatic(){ if(reduced){ sweep = 2.4; draw(); } }
sizeCanvas(); drawStatic();
if(!reduced) rafId = requestAnimationFrame(frame);
var resizeT;
window.addEventListener("resize", function(){
  clearTimeout(resizeT);
  resizeT = setTimeout(function(){ sizeCanvas(); drawStatic(); }, 120);
});
document.addEventListener("visibilitychange", function(){
  if(reduced) return;
  if(document.hidden){ cancelAnimationFrame(rafId); rafId = null; lastT = 0; }
  else if(!rafId){ rafId = requestAnimationFrame(frame); }
});

/* ================= marquee ================= */
var words = ["Internships","Hackathons","Research","Ambassador","Builder programs","Deadlines tracked","Ranked with reasons"];
var half = words.map(function(w,i){
  return "<span>" + w + " <b class=\"" + (i%3===2?"a":"") + "\">✦</b></span>";
}).join("");
document.getElementById("marquee").innerHTML = half + half;

/* ================= feature rows ================= */
var FEATURES = [
  {name:"Finds everything", body:"<strong>Internships, hackathons, research, ambassador and builder programs</strong> — five kinds of opportunity that usually live on five different sites, swept onto one scope with one deadline logic.",
   tags:["INTERNSHIPS","HACKATHONS","RESEARCH","AMBASSADOR","BUILDER"]},
  {name:"Filters for students", body:"Narrow by <strong>India, city, skill, remote and no-fee</strong> — the constraints that actually decide whether you can take something up, not just whether it sounds good.",
   tags:["INDIA","CITY","SKILL","REMOTE","NO-FEE"]},
  {name:"Typo-forgiving search", body:"Search that corrects near-misses instead of returning an empty page. <strong>“Internshp” still finds internships</strong> — try it in the panel below.",
   tags:["FUZZY MATCH","NO EMPTY RESULTS"]},
  {name:"Eligibility checker", body:"Every criterion is judged as <strong>met, not met, or not published</strong>. When a listing doesn’t state a requirement, the checker says so — it never invents a rejection.",
   tags:["MET","NOT MET","NOT PUBLISHED"]},
  {name:"Explained ranking", body:"Best-match ranking with its working shown: skill overlap, deadline pressure, location fit. <strong>Not a black box</strong> — if something ranks first, you can see exactly why.",
   tags:["SCORE BREAKDOWN","REASONS ATTACHED"]},
  {name:"Application tracker", body:"Track every application from saved to submitted, and <strong>export the whole tracker as CSV</strong> whenever you want your data out.",
   tags:["STATUS TRACKING","CSV EXPORT"]},
  {name:"Deadline reminders", body:"Reminders before things close, plus <strong>calendar / .ics export</strong> so deadlines live where you already look every morning.",
   tags:["REMINDERS","CALENDAR",".ICS"]},
  {name:"Source-linked listings", body:"Every listing links to its <strong>original source</strong> and carries a <strong>last-checked</strong> stamp — freshness you can verify, not freshness you’re asked to trust.",
   tags:["ORIGINAL SOURCE","LAST-CHECKED"]}
];
var rowsEl = document.getElementById("rows");
FEATURES.forEach(function(f,i){
  var row = document.createElement("div"); row.className = "row" + (i===0 ? " open" : "");
  row.innerHTML =
    "<button class=\"row-btn\" type=\"button\" aria-expanded=\"" + (i===0) + "\">" +
      "<span class=\"idx\">/0" + (i+1) + "</span><span class=\"name\">" + f.name + "</span><span class=\"plus\">+</span>" +
    "</button>" +
    "<div class=\"row-body\"><p>" + f.body + "</p><div class=\"tags\">" +
      f.tags.map(function(t){ return "<span>" + t + "</span>"; }).join("") +
    "</div></div>";
  row.querySelector(".row-btn").addEventListener("click", function(){
    var open = row.classList.toggle("open");
    this.setAttribute("aria-expanded", String(open));
  });
  rowsEl.appendChild(row);
});

/* ================= typo search ================= */
var CATALOG = ["internship","hackathon","research","ambassador","builder program","remote","india","no-fee","machine learning","web development","data science","open source","fellowship","scholarship"];
function lev(a,b){
  var m = a.length, n = b.length, d = [], i, j;
  for(i=0;i<=m;i++){ d[i]=[i]; }
  for(j=0;j<=n;j++){ d[0][j]=j; }
  for(i=1;i<=m;i++) for(j=1;j<=n;j++){
    d[i][j] = Math.min(d[i-1][j]+1, d[i][j-1]+1, d[i-1][j-1] + (a[i-1]===b[j-1]?0:1));
  }
  return d[m][n];
}
var qInput = document.getElementById("q"), searchOut = document.getElementById("searchOut");
qInput.addEventListener("input", function(){
  var q = qInput.value.trim().toLowerCase();
  if(q.length < 2){ searchOut.textContent = "Start typing — near-misses are corrected, not punished."; return; }
  var scored = CATALOG.map(function(c){
    var words = c.split(" ");
    var best = Math.min.apply(null, words.map(function(w){ return lev(q,w); }).concat([lev(q,c)]));
    var prefix = c.indexOf(q) === 0 || words.some(function(w){ return w.indexOf(q)===0; });
    return {c:c, d:best, prefix:prefix};
  }).filter(function(s){ return s.prefix || s.d <= Math.max(1, Math.floor(q.length/3)); })
    .sort(function(a,b){ return (a.prefix===b.prefix) ? a.d-b.d : (a.prefix?-1:1); })
    .slice(0,4);
  if(!scored.length){
    searchOut.innerHTML = "No contact for <b>“" + q + "”</b> — widen the sweep or try a skill like <span class=\"hit\">python</span>.";
    return;
  }
  var exact = scored[0].c === q || scored[0].prefix;
  searchOut.innerHTML = (exact ? "Contacts on scope: " : "Did you mean <b>“" + scored[0].c + "”</b>? Also on scope: ") +
    scored.map(function(s){ return "<span class=\"hit\">" + s.c + "</span>"; }).join(" · ");
});

/* ================= filter chips ================= */
var FILTERS = ["INDIA","MY CITY","MY SKILLS","REMOTE","NO-FEE","CLOSES ≤ 7 DAYS"];
var onFilters = {};
var chipsEl = document.getElementById("filterChips"), filterOut = document.getElementById("filterOut");
FILTERS.forEach(function(f){
  var b = document.createElement("button");
  b.className = "chip"; b.type = "button"; b.textContent = f;
  b.setAttribute("aria-pressed","false");
  b.addEventListener("click", function(){
    onFilters[f] = !onFilters[f];
    b.setAttribute("aria-pressed", String(onFilters[f]));
    var on = FILTERS.filter(function(x){ return onFilters[x]; });
    filterOut.innerHTML = on.length
      ? "Sweep narrowed to <b>" + on.join(" + ") + "</b> — every other contact is filtered off the scope."
      : "No filters set — showing the whole sweep.";
  });
  chipsEl.appendChild(b);
});

/* ================= eligibility ================= */
var CRITS = [
  {label:"Enrolled student (any year)", init:"met"},
  {label:"CGPA requirement published by the organiser", init:"na"},
  {label:"Branch / degree restriction", init:"met"},
  {label:"Prior internship experience required", init:"na"}
];
var critState = CRITS.map(function(c){ return c.init; });
var critsEl = document.getElementById("crits"), verdictEl = document.getElementById("verdict");
CRITS.forEach(function(c,i){
  var div = document.createElement("div"); div.className = "crit";
  div.innerHTML = "<p>" + c.label + "</p><div class=\"seg\" role=\"group\" aria-label=\"" + c.label + "\">" +
    [["met","MET"],["not","NOT MET"],["na","NOT PUBLISHED"]].map(function(o){
      return "<button type=\"button\" data-v=\"" + o[0] + "\" aria-pressed=\"" + (c.init===o[0]) + "\">" + o[1] + "</button>";
    }).join("") + "</div>";
  div.querySelectorAll("button").forEach(function(btn){
    btn.addEventListener("click", function(){
      critState[i] = btn.dataset.v;
      div.querySelectorAll("button").forEach(function(x){
        x.setAttribute("aria-pressed", String(x === btn));
      });
      renderVerdict();
    });
  });
  critsEl.appendChild(div);
});
function renderVerdict(){
  var not = critState.filter(function(s){ return s==="not"; }).length;
  var na  = critState.filter(function(s){ return s==="na"; }).length;
  var met = critState.filter(function(s){ return s==="met"; }).length;
  if(not > 0){
    verdictEl.innerHTML = "<b style=\"color:var(--red)\">VERDICT — NOT ELIGIBLE YET.</b> " + not +
      " criterion not met. The checker names it instead of hiding behind a generic rejection.";
  } else if(na > 0){
    verdictEl.innerHTML = "<b>VERDICT — LIKELY ELIGIBLE, " + na + " UNKNOWN" + (na>1?"S":"") + ".</b> " + met +
      " met, " + na + " not published by the organiser. Worth applying — and worth one clarifying look at the source page.";
  } else {
    verdictEl.innerHTML = "<b>VERDICT — ELIGIBLE.</b> All " + met + " criteria met and published. Nothing stands between you and the apply button.";
  }
}
renderVerdict();

/* ================= explained ranking ================= */
var FACTORS = [
  {id:"skill", label:"SKILL MATCH", weight:0.45, val:80},
  {id:"deadline", label:"DEADLINE FIT (TIME TO PREPARE)", weight:0.25, val:65},
  {id:"location", label:"LOCATION / REMOTE FIT", weight:0.20, val:90},
  {id:"fee", label:"NO-FEE BONUS", weight:0.10, val:100}
];
var factorsEl = document.getElementById("factors");
FACTORS.forEach(function(f){
  var div = document.createElement("div"); div.className = "factor";
  div.innerHTML = "<div class=\"top\"><label for=\"f-" + f.id + "\">" + f.label + " · ×" + f.weight.toFixed(2) +
    "</label><output id=\"o-" + f.id + "\">" + f.val + "</output></div>" +
    "<input type=\"range\" id=\"f-" + f.id + "\" min=\"0\" max=\"100\" value=\"" + f.val + "\">";
  factorsEl.appendChild(div);
  div.querySelector("input").addEventListener("input", function(){
    f.val = Number(this.value);
    document.getElementById("o-"+f.id).textContent = f.val;
    renderScore();
  });
});
function renderScore(){
  var total = 0, parts = [];
  FACTORS.forEach(function(f){
    var pts = f.val * f.weight;
    total += pts;
    parts.push(f.label.split(" (")[0].toLowerCase() + " <b>+" + pts.toFixed(1) + "</b>");
  });
  document.getElementById("scoreNum").textContent = Math.round(total);
  document.getElementById("scoreWhy").innerHTML =
    "WHY THIS RANK —<br>" + parts.join("<br>") + "<br>= every point accounted for.";
}
renderScore();

/* ================= tracker + exports ================= */
function inDays(n){
  var d = new Date(); d.setDate(d.getDate()+n);
  return d;
}
function fmt(d){
  return d.toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});
}
var TRACK = [
  {name:"SWE internship — demo listing", type:"Internship", days:3,  status:"APPLYING", cls:"soon", source:"Source-linked · checked today"},
  {name:"48-hour hackathon — demo listing", type:"Hackathon", days:6, status:"TEAM FORMING", cls:"soon", source:"Source-linked · checked today"},
  {name:"Research fellowship — demo listing", type:"Research", days:12, status:"SAVED", cls:"ok", source:"Source-linked · checked yesterday"},
  {name:"Campus ambassador — demo listing", type:"Ambassador", days:31, status:"APPLIED", cls:"done", source:"Source-linked · checked yesterday"},
  {name:"Builder program — demo listing", type:"Builder", days:24, status:"SAVED", cls:"ok", source:"Source-linked · checked today"}
];
var trackBody = document.getElementById("trackBody");
TRACK.forEach(function(r){
  var tr = document.createElement("tr");
  tr.innerHTML = "<td>" + r.name + "<small>" + r.source + "</small></td>" +
    "<td>" + r.type + "</td>" +
    "<td>" + fmt(inDays(r.days)) + "<small>" + r.days + " days left</small></td>" +
    "<td><span class=\"status " + r.cls + "\">" + r.status + "</span></td>";
  trackBody.appendChild(tr);
});
function download(name, text, type){
  var blob = new Blob([text], {type:type});
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); }, 2000);
}
var exportOut = document.getElementById("exportOut");
document.getElementById("csvBtn").addEventListener("click", function(){
  var rows = [["Opportunity","Type","Deadline","Days left","Status","Source"]];
  TRACK.forEach(function(r){
    rows.push([r.name, r.type, inDays(r.days).toISOString().slice(0,10), r.days, r.status, r.source]);
  });
  var csv = rows.map(function(r){
    return r.map(function(c){ return "\"" + String(c).replace(/"/g,"\"\"") + "\""; }).join(",");
  }).join("\n");
  download("opportunity-radar-tracker.csv", csv, "text/csv");
  exportOut.innerHTML = "<span class=\"hit\">CSV exported</span> — your tracker, out of the app and into your hands.";
});
document.getElementById("icsBtn").addEventListener("click", function(){
  function stamp(d){
    return d.toISOString().replace(/[-:]/g,"").split(".")[0] + "Z";
  }
  var lines = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Opportunity Radar//Deadlines//EN"];
  TRACK.forEach(function(r,i){
    var end = inDays(r.days); end.setHours(23,59,0,0);
    var start = new Date(end.getTime() - 60*60*1000);
    lines.push("BEGIN:VEVENT",
      "UID:opportunity-radar-" + i + "@demo",
      "DTSTAMP:" + stamp(new Date()),
      "DTSTART:" + stamp(start),
      "DTEND:" + stamp(end),
      "SUMMARY:Deadline — " + r.name,
      "DESCRIPTION:" + r.type + " · " + r.status + " · " + r.source,
      "BEGIN:VALARM","TRIGGER:-P1D","ACTION:DISPLAY",
      "DESCRIPTION:Closes tomorrow — " + r.name,"END:VALARM",
      "END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  download("opportunity-radar-deadlines.ics", lines.join("\r\n"), "text/calendar");
  exportOut.innerHTML = "<span class=\"hit\">.ics exported</span> — import it and every deadline lands in your calendar with a day-before reminder.";
});

/* ================= reveal on scroll ================= */
if("IntersectionObserver" in window && !reduced){
  var io = new IntersectionObserver(function(entries){
    entries.forEach(function(e){
      if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); }
    });
  }, {threshold:0.12});
  document.querySelectorAll(".reveal").forEach(function(el){ io.observe(el); });
} else {
  document.querySelectorAll(".reveal").forEach(function(el){ el.classList.add("in"); });
}
