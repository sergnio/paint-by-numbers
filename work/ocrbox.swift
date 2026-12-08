import Vision
import AppKit
import CoreImage
// usage: ocrbox <image> <boxes.tsv> ; boxes: x y w h per line -> prints best text\tconf per line
let a = CommandLine.arguments
let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: a[1]) as CFURL, nil)!
let img = CGImageSourceCreateImageAtIndex(src, 0, nil)!
let lines = try! String(contentsOfFile: a[2], encoding: .utf8).split(separator: "\n")
let ctx = CIContext()
for l in lines {
  let f = l.split(separator: "\t").map { Double($0)! }
  let pad = max(f[2], f[3]) * 0.6
  var r = CGRect(x: f[0]-pad, y: f[1]-pad, width: f[2]+2*pad, height: f[3]+2*pad).integral
  r = r.intersection(CGRect(x: 0, y: 0, width: img.width, height: img.height))
  guard let crop = img.cropping(to: r) else { print("\t0"); continue }
  let s = max(1.0, 96.0 / Double(crop.height))
  let ci = CIImage(cgImage: crop).transformed(by: CGAffineTransform(scaleX: s, y: s))
  let up = ctx.createCGImage(ci, from: ci.extent)!
  let req = VNRecognizeTextRequest()
  req.recognitionLevel = .accurate
  req.usesLanguageCorrection = false
  req.customWords = (1...24).map { String($0) }
  try? VNImageRequestHandler(cgImage: up, options: [:]).perform([req])
  // pick the observation nearest the crop centre
  var best = ("", Float(0)); var bd = 9.0
  for o in req.results ?? [] {
    guard let c = o.topCandidates(1).first else { continue }
    let d = abs(o.boundingBox.midX-0.5)+abs(o.boundingBox.midY-0.5)
    if d < bd { bd = d; best = (c.string, c.confidence) }
  }
  print("\(best.0)\t\(best.1)")
}
