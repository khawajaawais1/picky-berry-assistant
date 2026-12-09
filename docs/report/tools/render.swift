import PDFKit; import AppKit
let a = CommandLine.arguments; let doc = PDFDocument(url: URL(fileURLWithPath: a[1]))!
let pages = a[3].split(separator: ",").map { Int($0)! }
for n in pages { guard let p = doc.page(at: n-1) else { continue }
 let img = p.thumbnail(of: NSSize(width: 700, height: 990), for: .mediaBox)
 let rep = NSBitmapImageRep(data: img.tiffRepresentation!)!
 try! rep.representation(using: .jpeg, properties: [.compressionFactor: 0.6])!.write(to: URL(fileURLWithPath: "\(a[2])/p\(n).jpg")) }
