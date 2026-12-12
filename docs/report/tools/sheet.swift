import AppKit
let a = CommandLine.arguments; let dir = a[1]; let start = Int(a[2])!, count = Int(a[3])!
let w = 350.0, h = 495.0, cols = 4.0; let rows = ceil(Double(count)/cols)
let out = NSImage(size: NSSize(width: w*cols, height: h*rows)); out.lockFocus()
NSColor.gray.setFill(); NSRect(x:0,y:0,width:w*cols,height:h*rows).fill()
for i in 0..<count { let n = start+i
 guard let im = NSImage(contentsOfFile: "\(dir)/p\(n).jpg") else { continue }
 let c = Double(i % 4), r = Double(i / 4)
 im.draw(in: NSRect(x: c*w+2, y: (rows-1-r)*h+2, width: w-4, height: h-4)) }
out.unlockFocus()
let rep = NSBitmapImageRep(data: out.tiffRepresentation!)!
try! rep.representation(using: .jpeg, properties: [.compressionFactor: 0.7])!.write(to: URL(fileURLWithPath: "\(dir)/sheet\(start).jpg"))
