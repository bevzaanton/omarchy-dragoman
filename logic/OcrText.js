.pragma library

// Tidy tesseract output: rejoin lines broken inside a paragraph, keep blank
// lines as paragraph breaks and undo end-of-line hyphenation.
function clean(raw) {
  var s = String(raw || "").replace(/\r\n?/g, "\n").replace(/\f/g, "\n")
  s = s.split("\n").map(function(l) { return l.replace(/[ \t]+$/, "") }).join("\n")
  // "trans-\nlation" -> "translation" (letter, hyphen, break, lowercase letter)
  s = s.replace(/([A-Za-zÀ-ɏЀ-ӿ])-\n(?=[a-zß-ÿа-џґєії])/g, "$1")
  // A single break not after sentence punctuation joins the lines.
  s = s.replace(/([^.!?:;\n])\n(?!\n)/g, "$1 ")
  s = s.replace(/\n{3,}/g, "\n\n")
  s = s.replace(/[ \t]{2,}/g, " ")
  return s.split("\n").map(function(l) { return l.trim() }).join("\n").trim()
}
