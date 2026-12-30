import Foundation
import Vision
import CoreImage
import AppKit

// 命令行参数：vision_cutout <inputPath> <outputPngPath> [--crop]
guard CommandLine.arguments.count >= 3 else {
    fputs("Usage: vision_cutout <input> <output.png> [--crop]\n", stderr)
    exit(1)
}
let inputURL = URL(fileURLWithPath: CommandLine.arguments[1])
let outputURL = URL(fileURLWithPath: CommandLine.arguments[2])
let doCrop = CommandLine.arguments.contains("--crop")

guard let ciInput = CIImage(contentsOf: inputURL) else {
    fputs("Failed to load image: \(inputURL.path)\n", stderr)
    exit(2)
}

let handler = VNImageRequestHandler(ciImage: ciInput, options: [:])
let request = VNGenerateForegroundInstanceMaskRequest()

do {
    try handler.perform([request])
    guard let result = request.results?.first else {
        fputs("No foreground mask found for: \(inputURL.path)\n", stderr)
        exit(3)
    }
    let maskPixelBuffer = try result.generateScaledMaskForImage(forInstances: result.allInstances, from: handler)
    let maskCI = CIImage(cvPixelBuffer: maskPixelBuffer)

    let context = CIContext(options: [.useSoftwareRenderer: false])
    let clearBG = CIImage(color: CIColor(red: 0, green: 0, blue: 0, alpha: 0)).cropped(to: ciInput.extent)

    // 使用 CIBlendWithMask：input=原图, background=透明, mask=Apple Vision 软边前景掩码
    let blendFilter = CIFilter(name: "CIBlendWithMask")!
    blendFilter.setValue(ciInput, forKey: kCIInputImageKey)
    blendFilter.setValue(clearBG, forKey: kCIInputBackgroundImageKey)
    blendFilter.setValue(maskCI, forKey: kCIInputMaskImageKey)

    var outputCI = blendFilter.outputImage!

    // 可选：自动按前景有效像素包围盒紧致裁剪并留 8px 安全边距
    if doCrop {
        let extent = outputCI.extent
        let alphaFilter = CIFilter(name: "CIColorMatrix")!
        alphaFilter.setValue(maskCI, forKey: kCIInputImageKey)
        alphaFilter.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputRVector")
        alphaFilter.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputGVector")
        alphaFilter.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputBVector")
        alphaFilter.setValue(CIVector(x: 0, y: 0, z: 0, w: 1), forKey: "inputAVector")
        alphaFilter.setValue(CIVector(x: 0, y: 0, z: 0, w: 0), forKey: "inputBiasVector")
        if let alphaImg = alphaFilter.outputImage,
           let cgMask = context.createCGImage(alphaImg, from: extent) {
            let w = cgMask.width
            let h = cgMask.height
            if let data = cgMask.dataProvider?.data,
               let ptr = CFDataGetBytePtr(data) {
                let bpr = cgMask.bytesPerRow
                let bpp = cgMask.bitsPerPixel / 8
                var minX = w, minY = h, maxX = -1, maxY = -1
                for y in 0..<h {
                    let row = y * bpr
                    for x in 0..<w {
                        if ptr[row + x * bpp] > 10 {
                            if x < minX { minX = x }
                            if x > maxX { maxX = x }
                            if y < minY { minY = y }
                            if y > maxY { maxY = y }
                        }
                    }
                }
                if maxX > minX && maxY > minY {
                    let pad = 8
                    let rx0 = max(0, minX - pad)
                    let rx1 = min(w, maxX + pad + 1)
                    // CGImage y=0 在顶部，CIImage y=0 在底部
                    let ciTop = max(0, h - maxY - 1 - pad)
                    let ciBot = min(h, h - minY + pad)
                    let cropRect = CGRect(x: rx0, y: ciTop, width: rx1 - rx0, height: ciBot - ciTop)
                    outputCI = outputCI.cropped(to: cropRect)
                }
            }
        }
    }

    // 导出为标准 8-bit sRGBA PNG
    let outExtent = outputCI.extent
    let w = Int(outExtent.width.rounded())
    let h = Int(outExtent.height.rounded())
    let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h,
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
        colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
    )!
    let nsCtx = NSGraphicsContext(bitmapImageRep: rep)!
    let cgOut = context.createCGImage(outputCI, from: outExtent)!
    nsCtx.cgContext.draw(cgOut, in: CGRect(x: 0, y: 0, width: w, height: h))
    let pngData = rep.representation(using: .png, properties: [:])!
    try pngData.write(to: outputURL)
    print("VISION_CUTOUT_OK \(w)x\(h)")
} catch {
    fputs("Vision error: \(error)\n", stderr)
    exit(4)
}
