import Vision
import AppKit
// usage: ocr <image> <tileSize> <overlap>  -> prints "text\tx\ty\tw\th\tconf" in pixel coords (top-left origin)
let args = CommandLine.arguments
let url = URL(fileURLWithPath: args[1])
let tile = Int(args[2])!, ov = Int(args[3])!
guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
      let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else { exit(1) }
let W = img.width, H = img.height
var y = 0
while y < H {
  var x = 0
  while x < W {
    let r = CGRect(x: x, y: y, width: min(tile, W-x), height: min(tile, H-y))
    if let crop = img.cropping(to: r) {
      let req = VNRecognizeTextRequest()
      req.recognitionLevel = .accurate
      req.usesLanguageCorrection = false
      req.minimumTextHeight = 0.0
      try? VNImageRequestHandler(cgImage: crop, options: [:]).perform([req])
      for o in req.results ?? [] {
        for c in o.topCandidates(1) {
          // per-character-ish boxes: split string into tokens
          let s = c.string
          var idx = s.startIndex
          for tok in s.split(separator: " ", omittingEmptySubsequences: true) {
            let range = s.range(of: String(tok), range: idx..<s.endIndex)!
            idx = range.upperBound
            if let b = try? c.boundingBox(for: range) {
              let bb = b.boundingBox
              let px = Double(r.minX) + bb.minX * Double(r.width)
              let py = Double(r.minY) + (1 - bb.maxY) * Double(r.height)
              print("\(tok)\t\(Int(px))\t\(Int(py))\t\(Int(bb.width*Double(r.width)))\t\(Int(bb.height*Double(r.height)))\t\(c.confidence)")
            }
          }
        }
      }
    }
    x += tile - ov
  }
  y += tile - ov
}
